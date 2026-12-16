/**
 * Typed performance metric values and the snapshot published by the
 * performance monitor. Everything here is Phaser-free: browser and engine
 * state is injected so availability rules can be unit tested in Node.
 */

export type MetricStatus = "measured" | "estimated" | "unavailable"

export type MetricValue =
    | { status: "measured"; value: number; note?: string }
    | { status: "estimated"; value: number; note?: string }
    | { status: "unavailable"; reason: string }

export const measured = (value: number, note?: string): MetricValue => (note ? { status: "measured", value, note } : { status: "measured", value })
export const estimated = (value: number, note?: string): MetricValue => (note ? { status: "estimated", value, note } : { status: "estimated", value })
export const unavailable = (reason: string): MetricValue => ({ status: "unavailable", reason })

/** Numeric value of a metric, or null when it could not be measured. */
export function metricNumber(metric: MetricValue | undefined): number | null {
    if (!metric || metric.status === "unavailable") return null
    return metric.value
}

export interface PhaseMetric {
    average: MetricValue
    p95: MetricValue
}

export interface PhaseTimings {
    /** Game step (scene logic + physics) CPU time per frame. */
    logic: PhaseMetric
    /** Arcade physics world update + post update CPU time per frame (part of the step). */
    physics: PhaseMetric
    /** Renderer CPU time (submitting the frame) per frame. */
    renderCpu: PhaseMetric
    /** GPU time is not exposed to page scripts. */
    gpu: MetricValue
}

export interface FrameMetrics {
    fps: MetricValue
    loopFps: MetricValue
    average: MetricValue
    p95: MetricValue
    p99: MetricValue
    max: MetricValue
    samples: number
}

/** Frame pacing against the display (GRI-23). */
export interface PacingMetrics {
    /** Reference display rate: highest cadence confirmed from raw frame intervals. */
    refreshRate: MetricValue
    /** Cadence currently delivered (may be below the reference when frames are dropped). */
    cadence: MetricValue
    /** Time available per frame at the reference rate. */
    budget: MetricValue
    /** Frames in the window that took longer than the drop threshold. */
    droppedFrames: MetricValue
    /** Dropped frames as a fraction of the window (0..1). */
    droppedRatio: MetricValue
    /** Arcade physics steps per second currently applied. */
    physicsRate: MetricValue
}

export interface ResourceCounts {
    creatures: MetricValue
    playerCreatures: MetricValue
    enemyCreatures: MetricValue
    projectiles: MetricValue
    displayObjects: MetricValue
    updateListObjects: MetricValue
    physicsBodies: MetricValue
    colliders: MetricValue
    timers: MetricValue
    tweens: MetricValue
    preUpdateListeners: MetricValue
    updateListeners: MetricValue
    postUpdateListeners: MetricValue
    eventBusListeners: MetricValue
    /** Listeners on every scene event (gamestate, gameover...), not only the update phases. */
    sceneEventListeners: MetricValue
    /** Listeners registered on the creatures on the display list (combat events, input, destroy). */
    creatureListeners: MetricValue
    /** Modifier resource scopes (items, traits, auras) held by those creatures. */
    modifierScopes: MetricValue
    lights: MetricValue
    /** Lights held by the FX/projectile budget of the graphics preset (torches excluded). */
    dynamicLights: MetricValue
    /** Display objects with at least one post pipeline (post FX such as glow) attached. */
    postFxObjects: MetricValue
    particleEmitters: MetricValue
    aliveParticles: MetricValue
    textures: MetricValue
    inventoryItems: MetricValue
}

export interface MemoryMetrics {
    /** Texture memory estimated as width × height × 4 bytes per source. */
    textureRgbaBytes: MetricValue
    heapUsedBytes: MetricValue
    heapTotalBytes: MetricValue
    heapLimitBytes: MetricValue
}

/** Cumulative movement counters exposed by the scene (monotonic). */
export interface MovementCounterTotals {
    /** Avoidance algorithm in use (`indexed` or `legacy`). */
    strategy: string
    /** Neighbor queries answered by the proximity index. */
    queries: number
    /** Unit pairs examined: index candidates + steering obstacle checks (+ legacy scans). */
    pairs: number
    /** Proximity index rebuilds. */
    rebuilds: number
    /** Objects created by the movement code: legacy vectors/arrays/closures + proximity index buckets. */
    allocations: number
}

/** Per-frame movement cost (average / p95 over the frame window). */
export interface MovementMetrics {
    strategy: string
    queries: PhaseMetric
    pairs: PhaseMetric
    rebuilds: PhaseMetric
    allocations: PhaseMetric
}

export interface PerformanceSnapshot {
    /** Wall-clock timestamp (performance.now) of the sample. */
    timestamp: number
    gameState: string
    gameSpeed: number
    /** Effective graphics preset when the sample was taken (absent outside the Game scene). */
    graphicsPreset?: string
    frame: FrameMetrics
    pacing: PacingMetrics
    phases: PhaseTimings
    counts: ResourceCounts
    memory: MemoryMetrics
    /** Present when the host exposes movement counters. */
    movement?: MovementMetrics
}

export const GPU_UNAVAILABLE_REASON = "GPU timing is not exposed to the page; use the DevTools Performance GPU track"

// ---------------------------------------------------------------------------
// Texture memory estimate
// ---------------------------------------------------------------------------

export interface TextureSourceSize {
    width: number
    height: number
}

export const BYTES_PER_RGBA_PIXEL = 4

/**
 * Uncompressed RGBA footprint of the given texture sources. Always an
 * estimate: mipmaps, driver padding, compression and duplicated canvas copies
 * are not visible from the page.
 */
export function estimateTextureBytes(sources: Iterable<TextureSourceSize>): MetricValue {
    let total = 0
    let counted = 0

    for (const source of sources) {
        const width = Number(source.width)
        const height = Number(source.height)
        if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) continue
        total += width * height * BYTES_PER_RGBA_PIXEL
        counted += 1
    }

    return estimated(total, `${counted} sources, width × height × ${BYTES_PER_RGBA_PIXEL}; excludes mipmaps and driver memory`)
}

// ---------------------------------------------------------------------------
// JS heap
// ---------------------------------------------------------------------------

export interface HeapReading {
    used: MetricValue
    total: MetricValue
    limit: MetricValue
}

interface ChromiumMemoryInfo {
    usedJSHeapSize?: unknown
    totalJSHeapSize?: unknown
    jsHeapSizeLimit?: unknown
}

const HEAP_UNAVAILABLE_REASON = "performance.memory is not available in this browser"
const HEAP_NOTE = "reported by the browser (Chromium only, quantized)"

/** Read the non-standard Chromium `performance.memory`, or report it unavailable. */
export function readHeap(performanceLike: unknown): HeapReading {
    const memory = (performanceLike as { memory?: ChromiumMemoryInfo } | undefined)?.memory
    const used = memory?.usedJSHeapSize

    if (!memory || typeof used !== "number" || !Number.isFinite(used)) {
        const missing = unavailable(HEAP_UNAVAILABLE_REASON)
        return { used: missing, total: missing, limit: missing }
    }

    const read = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? measured(value, HEAP_NOTE) : unavailable(HEAP_UNAVAILABLE_REASON))

    return { used: read(used), total: read(memory.totalJSHeapSize), limit: read(memory.jsHeapSizeLimit) }
}

// ---------------------------------------------------------------------------
// Phaser Clock timers (no public API in Phaser 3.90)
// ---------------------------------------------------------------------------

const TIMER_UNAVAILABLE_REASON = "Phaser Clock does not expose its timer lists in this version"

/**
 * Count scheduled timers of a Phaser Clock. Phaser 3.90 keeps them in the
 * private `_active` and `_pendingInsertion` arrays; when that shape is not
 * found the metric is reported unavailable instead of guessed.
 */
export function countClockTimers(clock: unknown): MetricValue {
    const internals = clock as { _active?: unknown; _pendingInsertion?: unknown } | undefined
    if (!internals || !Array.isArray(internals._active) || !Array.isArray(internals._pendingInsertion)) {
        return unavailable(TIMER_UNAVAILABLE_REASON)
    }

    return measured(internals._active.length + internals._pendingInsertion.length)
}

/** Total listeners across every event of an emitter that exposes eventNames/listenerCount. */
export function countEmitterListeners(emitter: { eventNames(): Array<string | symbol>; listenerCount(event: string | symbol): number }): number {
    let total = 0
    for (const name of emitter.eventNames()) {
        total += emitter.listenerCount(name)
    }
    return total
}
