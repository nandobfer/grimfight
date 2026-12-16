/**
 * Debug crowd scenario: fills the arena with 10, 25 or 50 units in a fixed disposition,
 * lets them fight for a fixed game-time window and reports frame time and movement cost,
 * with either the indexed avoidance (the game) or the legacy one, for before/after
 * comparisons in the same build and browser.
 *
 * Same isolation as the soak script: run storage writes are suspended for the whole
 * session, the random state is saved and restored, rewards/records are suppressed, and
 * the session ends with a scene restart that rehydrates the untouched save.
 *
 * Phaser-free: the scene is reached through `CrowdGamePort`.
 */

import type { CrowdLayoutKind } from "../Movement/CrowdLayouts"
import type { MovementStrategy } from "../Movement/CombatProximity"
import type { MovementCounterTotals, PerformanceSnapshot } from "./PerformanceMetrics"
import type { TrajectorySummary } from "../Movement/TrajectoryTracker"
import type { SoakEnvironment } from "./SoakRunner"

export interface CrowdScenarioConfig {
    units: number
    layout: CrowdLayoutKind
    strategy: MovementStrategy
    /** Game time in preparation (idle) between building the crowd and starting the fight; measured as the preparation window. */
    settleMs: number
    /** Game time measured after the fight starts. */
    durationMs: number
    /** Keep abilities off (mana locked) so the window measures movement, not spell effects. */
    lockAbilities: boolean
}

export const defaultCrowdScenarioConfig: CrowdScenarioConfig = {
    units: 25,
    layout: "dispersed",
    strategy: "indexed",
    settleMs: 4000,
    durationMs: 15000,
    lockAbilities: true,
}

export interface CrowdAlive {
    player: number
    enemy: number
}

export interface CrowdGamePort {
    /** Idle and not owned by another debug session. */
    isIdle(): boolean
    isFighting(): boolean
    beginSession(config: CrowdScenarioConfig): void
    /** `resumeWrites` false keeps writes suspended until the scene reloads the save. */
    endSession(resumeWrites: boolean): void
    /** Replace both teams with the crowd (in idle). */
    setup(config: CrowdScenarioConfig): void
    /** Start the fight and put every unit on its spawn point. */
    startRound(config: CrowdScenarioConfig): void
    aliveCounts(): CrowdAlive
    enableMonitor(): void
    resetFrameWindow(): void
    capture(): PerformanceSnapshot
    /** Copy of the cumulative movement counters. */
    movementTotals(): MovementCounterTotals
    /** Trajectories sampled every frame since the fight started (null before it). */
    trajectory(): TrajectorySummary | null
    reloadScene(): void
    schedule(delayMs: number, callback: () => void): () => void
    environment(): SoakEnvironment
    isoNow(): string
}

export type CrowdStatus = "ready" | "running" | "completed" | "cancelled"

export interface CrowdMovementDelta {
    strategy: string
    queries: number
    pairs: number
    rebuilds: number
    allocations: number
}

export interface CrowdReport {
    reportVersion: 1
    kind: "crowd"
    status: Exclude<CrowdStatus, "ready" | "running">
    reason?: string
    startedAt: string
    finishedAt: string
    environment: SoakEnvironment
    config: CrowdScenarioConfig
    /** The fight was no longer running when the window closed. */
    endedEarly: boolean
    alive: { start: CrowdAlive | null; end: CrowdAlive | null }
    /** Monitor snapshot at the end of the preparation (idle) window, crowd already on the field. */
    preparation: PerformanceSnapshot | null
    /** Monitor snapshot at the end of the combat window (frame window = the fight only). */
    snapshot: PerformanceSnapshot | null
    /** Reach per team, heading reversals and wall crossings sampled every combat frame. */
    trajectory: TrajectorySummary | null
    /** Movement counters accumulated during the window. */
    movement: CrowdMovementDelta | null
}

export interface CrowdScenarioState {
    status: CrowdStatus
    config: CrowdScenarioConfig | null
}

const READY_STATE: CrowdScenarioState = Object.freeze({ status: "ready", config: null })

/** In-memory holder for the last report, so it survives the restart that ends a session. */
export class CrowdReportStore {
    private report: CrowdReport | null = null
    private readonly listeners = new Set<() => void>()

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener)
        return () => {
            this.listeners.delete(listener)
        }
    }

    readonly get = () => this.report

    set(report: CrowdReport | null) {
        this.report = report
        for (const listener of Array.from(this.listeners)) listener()
    }
}

export const crowdReportStore = new CrowdReportStore()

export function movementDelta(start: MovementCounterTotals, end: MovementCounterTotals): CrowdMovementDelta {
    return {
        strategy: end.strategy,
        queries: end.queries - start.queries,
        pairs: end.pairs - start.pairs,
        rebuilds: end.rebuilds - start.rebuilds,
        allocations: end.allocations - start.allocations,
    }
}

export class CrowdScenario {
    private readonly port: CrowdGamePort
    private readonly reportStore: Pick<CrowdReportStore, "set">
    private readonly subscribers = new Set<() => void>()
    private readonly cancels = new Set<() => void>()

    private state: CrowdScenarioState = READY_STATE
    private config: CrowdScenarioConfig = defaultCrowdScenarioConfig
    private startedAt = ""
    private startTotals: MovementCounterTotals | null = null
    private aliveAtStart: CrowdAlive | null = null
    private preparation: PerformanceSnapshot | null = null
    private disposed = false

    constructor(port: CrowdGamePort, reportStore: Pick<CrowdReportStore, "set"> = crowdReportStore) {
        this.port = port
        this.reportStore = reportStore
    }

    readonly subscribe = (listener: () => void): (() => void) => {
        this.subscribers.add(listener)
        return () => {
            this.subscribers.delete(listener)
        }
    }

    readonly getState = (): CrowdScenarioState => this.state

    get isRunning(): boolean {
        return this.state.status === "running"
    }

    /** Start a session; refused (false) while running, outside idle, after dispose or with an invalid size. */
    start(config: Partial<CrowdScenarioConfig> = {}): boolean {
        if (this.disposed || this.isRunning || !this.port.isIdle()) return false

        const units = Math.floor(config.units ?? defaultCrowdScenarioConfig.units)
        if (!Number.isFinite(units) || units < 2) return false

        this.config = { ...defaultCrowdScenarioConfig, ...config, units }
        this.startedAt = this.port.isoNow()
        this.startTotals = null
        this.aliveAtStart = null
        this.preparation = null

        this.port.beginSession(this.config)
        this.port.enableMonitor()
        this.port.setup(this.config)
        // the preparation window only holds idle frames with the crowd on the field
        this.port.resetFrameWindow()
        this.setState({ status: "running", config: this.config })

        this.schedule(this.config.settleMs, () => this.startFight())
        return true
    }

    cancel(reason = "cancelled by the user"): void {
        if (!this.isRunning) return
        this.finish("cancelled", true, reason, null)
    }

    /** Scene is shutting down: stop without reloading (it is already going away). */
    dispose(): void {
        if (this.disposed) return
        if (this.isRunning) this.finish("cancelled", false, "scene shut down during the crowd scenario", null)
        this.disposed = true
        this.subscribers.clear()
    }

    private startFight() {
        this.preparation = this.port.capture()
        this.port.startRound(this.config)
        this.port.resetFrameWindow()
        this.startTotals = this.port.movementTotals()
        this.aliveAtStart = this.port.aliveCounts()
        this.schedule(this.config.durationMs, () => this.finish("completed", true, undefined, this.port.capture()))
    }

    private finish(status: CrowdReport["status"], reload: boolean, reason: string | undefined, snapshot: PerformanceSnapshot | null) {
        this.cancelScheduled()

        const endTotals = this.startTotals ? this.port.movementTotals() : null
        const report: CrowdReport = {
            reportVersion: 1,
            kind: "crowd",
            status,
            ...(reason ? { reason } : {}),
            startedAt: this.startedAt,
            finishedAt: this.port.isoNow(),
            environment: this.port.environment(),
            config: { ...this.config },
            endedEarly: snapshot !== null && !this.port.isFighting(),
            alive: { start: this.aliveAtStart, end: this.startTotals ? this.port.aliveCounts() : null },
            preparation: this.preparation,
            snapshot,
            trajectory: this.startTotals ? this.port.trajectory() : null,
            movement: this.startTotals && endTotals ? movementDelta(this.startTotals, endTotals) : null,
        }

        this.reportStore.set(report)
        this.setState({ status, config: this.config })
        this.startTotals = null
        this.preparation = null

        this.port.endSession(!reload)
        if (reload) this.port.reloadScene()
    }

    private schedule(delayMs: number, callback: () => void) {
        let ran = false
        let cancel: (() => void) | undefined
        cancel = this.port.schedule(delayMs, () => {
            ran = true
            if (cancel) this.cancels.delete(cancel)
            if (!this.isRunning) return
            callback()
        })
        if (!ran) this.cancels.add(cancel)
    }

    private cancelScheduled() {
        for (const cancel of this.cancels) cancel()
        this.cancels.clear()
    }

    private setState(state: CrowdScenarioState) {
        this.state = state
        for (const subscriber of Array.from(this.subscribers)) subscriber()
    }
}
