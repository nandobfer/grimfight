/**
 * Optional frame-time and resource monitor owned by the Game scene.
 *
 * Disabled by default: while disabled it holds no listeners and collects
 * nothing. Enabling registers four game-loop listeners; every frame only
 * writes into fixed-size buffers, and resource counts are sampled at a limited
 * wall-clock rate. Snapshots are immutable and published through
 * `subscribe`/`getState` so React can read them with useSyncExternalStore.
 *
 * Phaser-free: engine and browser state come from an injected host.
 */

import { DROPPED_FRAME_BUDGET_RATIO, droppedFrameThresholdMs, frameBudgetMs } from "./FramePacing"
import { FrameSampleBuffer, fpsFromFrameTime } from "./FrameSampleBuffer"
import {
    GPU_UNAVAILABLE_REASON,
    estimated,
    MemoryMetrics,
    MovementCounterTotals,
    MovementMetrics,
    PacingMetrics,
    PerformanceSnapshot,
    PhaseMetric,
    ResourceCounts,
    TextureSourceSize,
    estimateTextureBytes,
    measured,
    readHeap,
    unavailable,
} from "./PerformanceMetrics"

export const GAME_PRE_STEP_EVENT = "prestep"
export const GAME_POST_STEP_EVENT = "poststep"
export const GAME_PRE_RENDER_EVENT = "prerender"
export const GAME_POST_RENDER_EVENT = "postrender"

type Listener = (...args: never[]) => void

export interface GameEventsLike {
    on(event: string, fn: Listener, context?: unknown): unknown
    off(event: string, fn?: Listener, context?: unknown): unknown
}

export interface PhysicsTimingLike {
    readonly orderPreserved: boolean
    setTiming(enabled: boolean): void
    takeFrameTime(): number
}

/** Display and physics rates reported by the physics rate controller. */
export interface PacingSourceLike {
    /** Delivered cadence currently confirmed. */
    readonly refreshHz: number | null
    /** Reference display rate (highest confirmed cadence); budget and drops use it. */
    readonly referenceHz: number | null
    readonly physicsHz: number
}

export interface PerformanceMonitorHost {
    gameEvents: GameEventsLike
    /**
     * Phaser TimeStep. `rawDelta` is the real interval between frames; `delta` is smoothed
     * (smoothStep replaces spikes with history values) and would hide stutters.
     */
    loop: { rawDelta: number; actualFps: number }
    physicsTiming?: PhysicsTimingLike
    /** Current pacing source (the controller is recreated on scene restarts). */
    pacing?: () => PacingSourceLike | undefined
    collectCounts(): ResourceCounts
    collectTextureSources(): Iterable<TextureSourceSize>
    readState(): { gameState: string; gameSpeed: number; graphicsPreset?: string }
    /** Cumulative movement counters; read every frame, so it must not allocate. */
    readMovementTotals?(): Readonly<MovementCounterTotals>
    /** The page `performance` object (read for the non-standard heap info). */
    performance?: unknown
    now(): number
}

export interface PerformanceMonitorOptions {
    /** Frames kept for average and percentiles. */
    frameCapacity: number
    /** Minimum wall-clock time between published snapshots. */
    sampleIntervalMs: number
}

export const defaultPerformanceMonitorOptions: PerformanceMonitorOptions = {
    frameCapacity: 600,
    sampleIntervalMs: 500,
}

export interface PerformanceMonitorState {
    enabled: boolean
    snapshot: PerformanceSnapshot | null
}

const DISABLED_STATE: PerformanceMonitorState = Object.freeze({ enabled: false, snapshot: null })
const NO_SAMPLES_REASON = "no frames sampled yet"
const NO_PACING_REASON = "physics rate controller not installed"
const MEASURING_REFRESH_REASON = "display refresh rate still being measured"

export class PerformanceMonitor {
    private readonly host: PerformanceMonitorHost
    private readonly options: PerformanceMonitorOptions
    private readonly frameTimes: FrameSampleBuffer
    private readonly logicTimes: FrameSampleBuffer
    private readonly physicsTimes: FrameSampleBuffer
    private readonly renderTimes: FrameSampleBuffer
    private readonly movementQueries: FrameSampleBuffer
    private readonly movementPairs: FrameSampleBuffer
    private readonly movementRebuilds: FrameSampleBuffer
    private readonly movementAllocations: FrameSampleBuffer
    /** Movement totals at the previous frame, to push per-frame deltas. */
    private lastMovement = { queries: 0, pairs: 0, rebuilds: 0, allocations: 0 }
    private readonly subscribers = new Set<() => void>()

    private enabled = false
    private declaredReference: number | null = null
    private disposed = false
    private state: PerformanceMonitorState = DISABLED_STATE
    private stepStart = -1
    private renderStart = -1
    private lastSampleAt = Number.NEGATIVE_INFINITY

    constructor(host: PerformanceMonitorHost, options: PerformanceMonitorOptions = defaultPerformanceMonitorOptions) {
        this.host = host
        this.options = options
        this.frameTimes = new FrameSampleBuffer(options.frameCapacity)
        this.logicTimes = new FrameSampleBuffer(options.frameCapacity)
        this.physicsTimes = new FrameSampleBuffer(options.frameCapacity)
        this.renderTimes = new FrameSampleBuffer(options.frameCapacity)
        this.movementQueries = new FrameSampleBuffer(options.frameCapacity)
        this.movementPairs = new FrameSampleBuffer(options.frameCapacity)
        this.movementRebuilds = new FrameSampleBuffer(options.frameCapacity)
        this.movementAllocations = new FrameSampleBuffer(options.frameCapacity)
    }

    get isEnabled(): boolean {
        return this.enabled
    }

    get isDisposed(): boolean {
        return this.disposed
    }

    readonly subscribe = (listener: () => void): (() => void) => {
        this.subscribers.add(listener)
        return () => {
            this.subscribers.delete(listener)
        }
    }

    readonly getState = (): PerformanceMonitorState => this.state

    enable(): void {
        if (this.enabled || this.disposed) return
        this.enabled = true

        const events = this.host.gameEvents
        events.on(GAME_PRE_STEP_EVENT, this.onPreStep)
        events.on(GAME_POST_STEP_EVENT, this.onPostStep)
        events.on(GAME_PRE_RENDER_EVENT, this.onPreRender)
        events.on(GAME_POST_RENDER_EVENT, this.onPostRender)
        this.host.physicsTiming?.setTiming(true)

        this.resetBuffers()
        this.lastSampleAt = Number.NEGATIVE_INFINITY
        this.publish({ enabled: true, snapshot: this.capture() })
    }

    disable(): void {
        if (!this.enabled) return
        this.enabled = false

        const events = this.host.gameEvents
        events.off(GAME_PRE_STEP_EVENT, this.onPreStep)
        events.off(GAME_POST_STEP_EVENT, this.onPostStep)
        events.off(GAME_PRE_RENDER_EVENT, this.onPreRender)
        events.off(GAME_POST_RENDER_EVENT, this.onPostRender)
        this.host.physicsTiming?.setTiming(false)

        this.resetBuffers()
        this.publish(DISABLED_STATE)
    }

    setEnabled(enabled: boolean): void {
        if (enabled) this.enable()
        else this.disable()
    }

    /** Stop collecting and drop subscribers; the monitor cannot be enabled again. */
    dispose(): void {
        if (this.disposed) return
        this.disable()
        this.disposed = true
        this.subscribers.clear()
    }

    /** Clear the frame windows, e.g. so a soak round only reports its own frames. */
    resetFrameWindow(): void {
        this.resetBuffers()
    }

    /** Build a snapshot right now (counts included), regardless of the sampling interval. */
    capture(): PerformanceSnapshot {
        const frameStats = this.frameTimes.stats()
        const loopFps = this.host.loop.actualFps
        const state = this.host.readState()
        const textureBytes = estimateTextureBytes(this.host.collectTextureSources())
        const heap = readHeap(this.host.performance)
        const memory: MemoryMetrics = {
            textureRgbaBytes: textureBytes,
            heapUsedBytes: heap.used,
            heapTotalBytes: heap.total,
            heapLimitBytes: heap.limit,
        }

        const fps = frameStats ? fpsFromFrameTime(frameStats.average) : null

        return {
            timestamp: this.host.now(),
            gameState: state.gameState,
            gameSpeed: state.gameSpeed,
            ...(state.graphicsPreset === undefined ? {} : { graphicsPreset: state.graphicsPreset }),
            frame: {
                fps: fps === null ? unavailable(NO_SAMPLES_REASON) : measured(fps),
                loopFps: Number.isFinite(loopFps) && loopFps > 0 ? measured(loopFps, "Phaser loop smoothed rate") : unavailable(NO_SAMPLES_REASON),
                average: frameStats ? measured(frameStats.average) : unavailable(NO_SAMPLES_REASON),
                p95: frameStats ? measured(frameStats.p95) : unavailable(NO_SAMPLES_REASON),
                p99: frameStats ? measured(frameStats.p99) : unavailable(NO_SAMPLES_REASON),
                max: frameStats ? measured(frameStats.max) : unavailable(NO_SAMPLES_REASON),
                samples: frameStats?.count ?? 0,
            },
            pacing: this.capturePacing(),
            phases: {
                logic: phaseMetric(this.logicTimes),
                physics: this.host.physicsTiming
                    ? phaseMetric(this.physicsTimes, this.host.physicsTiming.orderPreserved ? undefined : "physics listener order could not be verified")
                    : { average: unavailable("physics timing dispatcher not installed"), p95: unavailable("physics timing dispatcher not installed") },
                renderCpu: phaseMetric(this.renderTimes, "CPU time to submit the frame; WebGL executes asynchronously"),
                gpu: unavailable(GPU_UNAVAILABLE_REASON),
            },
            counts: this.host.collectCounts(),
            memory,
            ...(this.host.readMovementTotals ? { movement: this.movementMetrics(this.host.readMovementTotals().strategy) } : {}),
        }
    }

    private movementMetrics(strategy: string): MovementMetrics {
        return {
            strategy,
            queries: phaseMetric(this.movementQueries, "neighbor queries per frame"),
            pairs: phaseMetric(this.movementPairs, "unit pairs examined per frame (index candidates + steering checks)"),
            rebuilds: phaseMetric(this.movementRebuilds, "proximity index rebuilds per frame"),
            allocations: phaseMetric(this.movementAllocations, "objects created by the movement code per frame: legacy vectors, arrays and closures; indexed proximity buckets (created the first time a cell is touched)"),
        }
    }

    private primeMovement() {
        const totals = this.host.readMovementTotals?.()
        if (!totals) return
        this.lastMovement.queries = totals.queries
        this.lastMovement.pairs = totals.pairs
        this.lastMovement.rebuilds = totals.rebuilds
        this.lastMovement.allocations = totals.allocations
    }

    private sampleMovement() {
        const totals = this.host.readMovementTotals?.()
        if (!totals) return
        const last = this.lastMovement
        this.movementQueries.push(totals.queries - last.queries)
        this.movementPairs.push(totals.pairs - last.pairs)
        this.movementRebuilds.push(totals.rebuilds - last.rebuilds)
        this.movementAllocations.push(totals.allocations - last.allocations)
        last.queries = totals.queries
        last.pairs = totals.pairs
        last.rebuilds = totals.rebuilds
        last.allocations = totals.allocations
    }

    /** Monitor refresh rate declared for the measurement, or null to use the highest observed cadence. */
    get declaredReferenceHz(): number | null {
        return this.declaredReference
    }

    /**
     * Declare the monitor refresh rate (e.g. 144 on the reference notebook). The page cannot read
     * it, and a session that never reaches the display rate would otherwise take its own slower
     * cadence as the reference and hide every drop. `null` goes back to the observed reference.
     * Kept across enable/disable; a new scene starts without it.
     */
    setDeclaredReferenceHz(hz: number | null): void {
        this.declaredReference = hz !== null && Number.isFinite(hz) && hz > 0 ? hz : null
        if (this.enabled) this.publish({ enabled: true, snapshot: this.capture() })
    }

    /** Budget and dropped frames derived from the reference refresh rate and the raw frame window. */
    private capturePacing(): PacingMetrics {
        const source = this.host.pacing?.()
        const missing = unavailable(NO_PACING_REASON)
        const physicsRate = source ? measured(source.physicsHz, "Arcade fixed steps per second") : missing
        const cadence = !source
            ? missing
            : source.refreshHz === null
              ? unavailable(MEASURING_REFRESH_REASON)
              : estimated(source.refreshHz, "median raw frame interval of the last confirmed window")

        // The reference, never the delivered cadence: delivering every other refresh must count as drops.
        // A declared monitor rate wins over the observed one, which cannot exceed what the game delivered.
        const declared = this.declaredReference
        const hz = declared ?? source?.referenceHz ?? null
        if (hz === null) {
            const reason = source ? unavailable(MEASURING_REFRESH_REASON) : missing
            return { refreshRate: reason, cadence, budget: reason, droppedFrames: reason, droppedRatio: reason, physicsRate }
        }
        const refreshRate =
            declared !== null
                ? measured(declared, "declared monitor refresh rate")
                : estimated(hz, "highest confirmed cadence (median raw frame interval snapped to a common refresh rate); declare the monitor rate if the game never reached it")

        const samples = this.frameTimes.length
        const dropNote = `frames over ${DROPPED_FRAME_BUDGET_RATIO}× the budget (raw interval)`
        const dropped = this.frameTimes.countAbove(droppedFrameThresholdMs(hz))
        return {
            refreshRate,
            cadence,
            budget: estimated(frameBudgetMs(hz), "1000 / refresh rate"),
            droppedFrames: samples ? measured(dropped, dropNote) : unavailable(NO_SAMPLES_REASON),
            droppedRatio: samples ? measured(dropped / samples, dropNote) : unavailable(NO_SAMPLES_REASON),
            physicsRate,
        }
    }

    private resetBuffers() {
        this.frameTimes.clear()
        this.logicTimes.clear()
        this.physicsTimes.clear()
        this.renderTimes.clear()
        this.movementQueries.clear()
        this.movementPairs.clear()
        this.movementRebuilds.clear()
        this.movementAllocations.clear()
        this.primeMovement()
        this.stepStart = -1
        this.renderStart = -1
        this.host.physicsTiming?.takeFrameTime()
    }

    private publish(state: PerformanceMonitorState) {
        this.state = state
        for (const subscriber of Array.from(this.subscribers)) {
            subscriber()
        }
    }

    private readonly onPreStep = () => {
        this.stepStart = this.host.now()
    }

    private readonly onPostStep = () => {
        if (this.stepStart < 0) return
        this.logicTimes.push(this.host.now() - this.stepStart)
        this.stepStart = -1
    }

    private readonly onPreRender = () => {
        this.renderStart = this.host.now()
    }

    private readonly onPostRender = () => {
        const now = this.host.now()
        if (this.renderStart >= 0) {
            this.renderTimes.push(now - this.renderStart)
            this.renderStart = -1
        }

        this.frameTimes.push(this.host.loop.rawDelta)
        this.sampleMovement()
        if (this.host.physicsTiming) this.physicsTimes.push(this.host.physicsTiming.takeFrameTime())

        if (now - this.lastSampleAt < this.options.sampleIntervalMs) return
        this.lastSampleAt = now
        this.publish({ enabled: true, snapshot: this.capture() })
    }
}

function phaseMetric(buffer: FrameSampleBuffer, note?: string): PhaseMetric {
    const stats = buffer.stats()
    if (!stats) return { average: unavailable(NO_SAMPLES_REASON), p95: unavailable(NO_SAMPLES_REASON) }
    return { average: measured(stats.average, note), p95: measured(stats.p95, note) }
}

