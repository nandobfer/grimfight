/**
 * Automated soak script: plays N rounds on a fixed floor with the current
 * composition, steering forced victories and defeats, and records comparable
 * checkpoints for the performance report.
 *
 * Phaser-free: the Game scene is reached through `SoakGamePort`, so the flow
 * (checkpoints, outcome coverage, cleanup, save isolation) is unit tested in Node.
 */

import type { PerformanceSnapshot } from "./PerformanceMetrics"
import { metricNumber } from "./PerformanceMetrics"
import { analyzeResourceTrends, defaultResourceTrendOptions, ResourceTrendOptions, ResourceTrendResult, TrendPoint } from "./ResourceTrend"

export type SoakOutcome = "victory" | "defeat"

export const SOAK_OUTCOMES: readonly SoakOutcome[] = ["victory", "defeat"]

/** Scene event the Game emits when a round's outcome is decided, before rewards or penalties change the floor. */
export const ROUND_RESOLVED_EVENT = "round-resolved"

export interface SoakConfig {
    rounds: number
    /** Game time to wait in idle (frame window restarted on entry) before the idle checkpoint and the round start. */
    idleSettleMs: number
    /** Game time a round may run before the planned outcome is forced. */
    combatWindowMs: number
}

export const defaultSoakConfig: SoakConfig = {
    rounds: 100,
    idleSettleMs: 1500,
    combatWindowMs: 12000,
}

export interface SoakEnvironment {
    arena?:string
    appVersion: string
    renderer: string
    devicePixelRatio: number | null
    userAgent: string | null
    /** Effective graphics preset of the session. */
    graphicsPreset?: string
}

export interface SoakGamePort {
    isIdle(): boolean
    isFighting(): boolean
    currentFloor(): number
    /**
     * Turn the soak session on: milestone prompts, loot and records suppressed, and run
     * storage writes suspended so the real save is never replaced, even if the page dies.
     */
    beginSession(baseFloor: number): void
    /** Turn the session off. `resumeWrites` false keeps writes suspended until the scene reloads the save. */
    endSession(resumeWrites: boolean): void
    /** Refill lives and rebuild the base floor with a fixed encounter so every round starts from the same point. */
    prepareRound(baseFloor: number): void
    startRound(): void
    /** Kill the losing side through the normal death path. */
    forceOutcome(outcome: SoakOutcome): void
    enableMonitor(): void
    capture(): PerformanceSnapshot
    resetFrameWindow(): void
    /** Restart the scene so it rehydrates the restored save. */
    reloadScene(): void
    onRoundResolved(listener: (outcome: SoakOutcome) => void): () => void
    /** Schedule on the game clock; returns a cancel function. */
    schedule(delayMs: number, callback: () => void): () => void
    environment(): SoakEnvironment
    isoNow(): string
}

export interface SoakRoundRecord {
    round: number
    planned: SoakOutcome
    outcome: SoakOutcome | null
    matchedPlan: boolean
    forced: boolean
    /** Taken after the idle settle; its frame window only contains idle frames. */
    idle: PerformanceSnapshot
    /** Mid-window combat checkpoint; null when the round ended before it. */
    combat: PerformanceSnapshot | null
    /** Taken when the outcome is decided, before rewards/penalties; its frame window covers the whole fight. */
    roundEnd: PerformanceSnapshot | null
}

export type SoakStatus = "ready" | "running" | "completed" | "incomplete" | "cancelled"

export type SoakFinalStatus = Exclude<SoakStatus, "ready" | "running">

export interface SoakReport {
    reportVersion: 2
    /** `incomplete`: every round ran but victories and defeats were not both exercised. */
    status: SoakFinalStatus
    reason?: string
    startedAt: string
    finishedAt: string
    environment: SoakEnvironment
    config: SoakConfig
    baseFloor: number
    totals: { rounds: number; victories: number; defeats: number; forced: number; unplanned: number }
    coverage: { missing: SoakOutcome[] }
    rounds: SoakRoundRecord[]
    trends: { idle: ResourceTrendResult[]; combat: ResourceTrendResult[]; roundEndVictory: ResourceTrendResult[]; roundEndDefeat: ResourceTrendResult[] }
    persistentGrowth: { idle: string[]; combat: string[]; roundEndVictory: string[]; roundEndDefeat: string[] }
}

export interface SoakRunnerState {
    status: SoakStatus
    round: number
    totalRounds: number
    victories: number
    defeats: number
}

const READY_STATE: SoakRunnerState = Object.freeze({ status: "ready", round: 0, totalRounds: 0, victories: 0, defeats: 0 })

const INTERRUPTED_REASON = "round interrupted: the game left combat without a result (manual reset or floor change)"

/** Flatten a snapshot into numeric metrics comparable between checkpoints. */
export function snapshotTrendPoint(snapshot: PerformanceSnapshot): TrendPoint {
    const point: TrendPoint = {
        frameAverageMs: metricNumber(snapshot.frame.average),
        frameP95Ms: metricNumber(snapshot.frame.p95),
        frameP99Ms: metricNumber(snapshot.frame.p99),
        logicAverageMs: metricNumber(snapshot.phases.logic.average),
        physicsAverageMs: metricNumber(snapshot.phases.physics.average),
        renderCpuAverageMs: metricNumber(snapshot.phases.renderCpu.average),
    }

    for (const [key, value] of Object.entries(snapshot.counts)) point[key] = metricNumber(value)
    for (const [key, value] of Object.entries(snapshot.memory)) point[key] = metricNumber(value)

    return point
}

/**
 * Outcome to plan for the next round: the one exercised less so far (alternating on
 * ties). If fights keep ending early with the same natural result, every following
 * round keeps asking for the missing one.
 */
export function plannedOutcome(victories: number, defeats: number): SoakOutcome {
    return victories <= defeats ? "victory" : "defeat"
}

/** In-memory holder for the last report, so it survives the scene restart that ends a soak. */
export class SoakReportStore {
    private report: SoakReport | null = null
    private readonly listeners = new Set<() => void>()

    readonly subscribe = (listener: () => void) => {
        this.listeners.add(listener)
        return () => {
            this.listeners.delete(listener)
        }
    }

    readonly get = () => this.report

    set(report: SoakReport | null) {
        this.report = report
        for (const listener of Array.from(this.listeners)) listener()
    }
}

export const soakReportStore = new SoakReportStore()

export class SoakRunner {
    private readonly port: SoakGamePort
    private readonly trendOptions: ResourceTrendOptions
    private readonly reportStore: Pick<SoakReportStore, "set">
    private readonly subscribers = new Set<() => void>()
    private readonly cancels = new Set<() => void>()

    private state: SoakRunnerState = READY_STATE
    private config: SoakConfig = defaultSoakConfig
    private stopListeningRounds?: () => void
    private rounds: SoakRoundRecord[] = []
    private current?: SoakRoundRecord
    private baseFloor = 1
    private startedAt = ""
    private disposed = false

    constructor(port: SoakGamePort, reportStore: Pick<SoakReportStore, "set"> = soakReportStore, trendOptions: ResourceTrendOptions = defaultResourceTrendOptions) {
        this.port = port
        this.reportStore = reportStore
        this.trendOptions = trendOptions
    }

    readonly subscribe = (listener: () => void): (() => void) => {
        this.subscribers.add(listener)
        return () => {
            this.subscribers.delete(listener)
        }
    }

    readonly getState = (): SoakRunnerState => this.state

    get isRunning(): boolean {
        return this.state.status === "running"
    }

    /** Start the soak; refused (false) while another one runs, during combat or after dispose. */
    start(config: Partial<SoakConfig> = {}): boolean {
        if (this.disposed || this.isRunning || !this.port.isIdle()) return false

        const rounds = Math.floor(config.rounds ?? defaultSoakConfig.rounds)
        if (!Number.isFinite(rounds) || rounds <= 0) return false

        this.config = { ...defaultSoakConfig, ...config, rounds }
        this.rounds = []
        this.current = undefined
        this.baseFloor = this.port.currentFloor()
        this.startedAt = this.port.isoNow()

        this.port.beginSession(this.baseFloor)
        this.port.enableMonitor()
        this.stopListeningRounds = this.port.onRoundResolved(this.onRoundResolved)

        this.setState({ status: "running", round: 0, totalRounds: rounds, victories: 0, defeats: 0 })
        this.scheduleNextRound()
        return true
    }

    /** Cancel a running soak: restores the save and reloads the scene. */
    cancel(reason = "cancelled by the user"): void {
        if (!this.isRunning) return
        this.finish("cancelled", true, reason)
    }

    /**
     * Scene is shutting down: stop everything and put the save back, without
     * reloading (the scene is already going away).
     */
    dispose(): void {
        if (this.disposed) return
        if (this.isRunning) this.finish("cancelled", false, "scene shut down during the soak")
        this.disposed = true
        this.subscribers.clear()
    }

    private scheduleNextRound() {
        if (this.state.round >= this.config.rounds) {
            const missing = this.missingOutcomes()
            if (missing.length) this.finish("incomplete", true, `no ${missing.join(" or ")} was exercised`)
            else this.finish("completed", true)
            return
        }

        this.schedule(0, () => {
            this.port.prepareRound(this.baseFloor)
            // The idle checkpoint must only contain idle frames, not the tail of the last fight.
            this.port.resetFrameWindow()
            this.schedule(this.config.idleSettleMs, () => this.startRound())
        })
    }

    private startRound() {
        if (!this.port.isIdle()) {
            // Something else is resolving; try again after another settle window.
            this.schedule(this.config.idleSettleMs, () => this.startRound())
            return
        }

        const planned = plannedOutcome(this.state.victories, this.state.defeats)
        const record: SoakRoundRecord = {
            round: this.state.round + 1,
            planned,
            outcome: null,
            matchedPlan: false,
            forced: false,
            idle: this.port.capture(),
            combat: null,
            roundEnd: null,
        }
        this.current = record

        this.port.resetFrameWindow()
        this.port.startRound()

        this.schedule(this.config.combatWindowMs / 2, () => {
            if (this.current !== record) return
            if (this.port.isFighting()) record.combat = this.port.capture()
            else this.checkInterrupted(record)
        })
        this.schedule(this.config.combatWindowMs, () => this.forcePlannedOutcome(record))
    }

    /** Force the planned outcome; retried while the same round keeps fighting (e.g. a death spawned new units). */
    private forcePlannedOutcome(record: SoakRoundRecord) {
        if (this.current !== record) return
        if (!this.port.isFighting()) {
            this.checkInterrupted(record)
            return
        }

        record.forced = true
        this.port.forceOutcome(record.planned)

        if (this.current !== record) return
        this.schedule(this.config.combatWindowMs / 2, () => this.forcePlannedOutcome(record))
    }

    /**
     * The round left combat but no outcome arrived. A normal ending resolves a moment
     * after combat stops, so wait one settle window before treating it as an
     * interruption (manual reset round, floor change) and cancelling with a restore.
     */
    private checkInterrupted(record: SoakRoundRecord) {
        this.schedule(this.config.idleSettleMs, () => {
            if (this.current !== record || this.port.isFighting()) return
            this.finish("cancelled", true, INTERRUPTED_REASON)
        })
    }

    private readonly onRoundResolved = (outcome: SoakOutcome) => {
        if (!this.isRunning || !this.current) return

        const record = this.current
        this.current = undefined
        this.cancelScheduled()

        record.outcome = outcome
        record.matchedPlan = outcome === record.planned
        record.roundEnd = this.port.capture()
        this.rounds.push(record)

        this.setState({
            ...this.state,
            round: this.state.round + 1,
            victories: this.state.victories + (outcome === "victory" ? 1 : 0),
            defeats: this.state.defeats + (outcome === "defeat" ? 1 : 0),
        })

        // The outcome arrives before rewards/penalties are applied. Continue (or finish and
        // restart) only after that resolution is over, so the session still suppresses
        // milestone rewards for the last round's floor advance.
        this.schedule(0, () => this.scheduleNextRound())
    }

    private missingOutcomes(): SoakOutcome[] {
        return SOAK_OUTCOMES.filter((outcome) => !this.rounds.some((round) => round.outcome === outcome))
    }

    private finish(status: SoakFinalStatus, reload: boolean, reason?: string) {
        this.cancelScheduled()
        this.stopListeningRounds?.()
        this.stopListeningRounds = undefined
        this.current = undefined

        this.reportStore.set(this.buildReport(status, reason))
        this.setState({ ...this.state, status })

        // Nothing is written back to storage: the soak never wrote the run keys (writes are
        // suspended), and storage may hold newer progress saved by another tab meanwhile.
        // With a reload, writes stay suspended until the scene has rehydrated the current save.
        this.port.endSession(!reload)
        if (reload) this.port.reloadScene()
    }

    private buildReport(status: SoakFinalStatus, reason?: string): SoakReport {
        const points = (pick: (round: SoakRoundRecord) => PerformanceSnapshot | null, outcome?: SoakOutcome) =>
            this.rounds.flatMap((round) => {
                if (outcome && round.outcome !== outcome) return []
                const snapshot = pick(round)
                return snapshot ? [snapshotTrendPoint(snapshot)] : []
            })

        const idle = analyzeResourceTrends(points((round) => round.idle), this.trendOptions)
        const combat = analyzeResourceTrends(points((round) => round.combat), this.trendOptions)
        // Victory and defeat end with different survivors, so their end checkpoints are compared separately.
        const roundEndVictory = analyzeResourceTrends(points((round) => round.roundEnd, "victory"), this.trendOptions)
        const roundEndDefeat = analyzeResourceTrends(points((round) => round.roundEnd, "defeat"), this.trendOptions)
        const flagged = (results: ResourceTrendResult[]) => results.filter((result) => result.persistentGrowth).map((result) => result.metric)

        return {
            reportVersion: 2,
            status,
            ...(reason ? { reason } : {}),
            startedAt: this.startedAt,
            finishedAt: this.port.isoNow(),
            environment: this.port.environment(),
            config: { ...this.config },
            baseFloor: this.baseFloor,
            totals: {
                rounds: this.rounds.length,
                victories: this.rounds.filter((round) => round.outcome === "victory").length,
                defeats: this.rounds.filter((round) => round.outcome === "defeat").length,
                forced: this.rounds.filter((round) => round.forced).length,
                unplanned: this.rounds.filter((round) => !round.matchedPlan).length,
            },
            coverage: { missing: this.missingOutcomes() },
            rounds: this.rounds,
            trends: { idle, combat, roundEndVictory, roundEndDefeat },
            persistentGrowth: { idle: flagged(idle), combat: flagged(combat), roundEndVictory: flagged(roundEndVictory), roundEndDefeat: flagged(roundEndDefeat) },
        }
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

    private setState(state: SoakRunnerState) {
        this.state = state
        for (const subscriber of Array.from(this.subscribers)) subscriber()
    }
}
