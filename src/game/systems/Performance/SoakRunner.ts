/**
 * Automated soak script: plays N rounds on a fixed floor with the current
 * composition, alternating forced victories and defeats, and records comparable
 * checkpoints for the performance report.
 *
 * Phaser-free: the Game scene is reached through `SoakGamePort`, so the flow
 * (checkpoints, alternation, cleanup, save restore) is unit tested in Node.
 */

import type { PerformanceSnapshot } from "./PerformanceMetrics"
import { metricNumber } from "./PerformanceMetrics"
import { analyzeResourceTrends, defaultResourceTrendOptions, ResourceTrendOptions, ResourceTrendResult, TrendPoint } from "./ResourceTrend"
import type { RunStorageBackup } from "../../tools/RunStorage"

export type SoakOutcome = "victory" | "defeat"

/** Scene event the Game emits once a round is resolved, after rewards or penalties were applied. */
export const ROUND_RESOLVED_EVENT = "round-resolved"

export interface SoakConfig {
    rounds: number
    /** Game time to wait in idle before the idle checkpoint and the round start. */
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
    appVersion: string
    renderer: string
    devicePixelRatio: number | null
    userAgent: string | null
}

export interface SoakGamePort {
    isIdle(): boolean
    isFighting(): boolean
    currentFloor(): number
    backupStorage(): RunStorageBackup
    restoreStorage(backup: RunStorageBackup): void
    /** Turn the soak session on (milestone prompts, loot and records suppressed). */
    beginSession(baseFloor: number): void
    endSession(): void
    /** Refill lives and rebuild the base floor so every round starts from the same point. */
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
    forced: boolean
    idle: PerformanceSnapshot
    /** Mid-window combat checkpoint; null when the round ended before it. */
    combat: PerformanceSnapshot | null
    /** Snapshot when the round resolved; its frame window covers the whole fight. */
    roundEnd: PerformanceSnapshot | null
}

export type SoakStatus = "ready" | "running" | "completed" | "cancelled"

export interface SoakReport {
    reportVersion: 1
    status: Exclude<SoakStatus, "ready" | "running">
    startedAt: string
    finishedAt: string
    environment: SoakEnvironment
    config: SoakConfig
    baseFloor: number
    totals: { rounds: number; victories: number; defeats: number; forced: number }
    rounds: SoakRoundRecord[]
    trends: { idle: ResourceTrendResult[]; combat: ResourceTrendResult[]; roundEnd: ResourceTrendResult[] }
    persistentGrowth: { idle: string[]; combat: string[]; roundEnd: string[] }
}

export interface SoakRunnerState {
    status: SoakStatus
    round: number
    totalRounds: number
    victories: number
    defeats: number
}

const READY_STATE: SoakRunnerState = Object.freeze({ status: "ready", round: 0, totalRounds: 0, victories: 0, defeats: 0 })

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

/** In-memory holder for the last report, so it survives the scene restart that ends a soak. */
class SoakReportStore {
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
    private readonly reportStore: SoakReportStore
    private readonly subscribers = new Set<() => void>()
    private readonly cancels = new Set<() => void>()

    private state: SoakRunnerState = READY_STATE
    private config: SoakConfig = defaultSoakConfig
    private backup: RunStorageBackup | null = null
    private stopListeningRounds?: () => void
    private rounds: SoakRoundRecord[] = []
    private current?: SoakRoundRecord
    private baseFloor = 1
    private startedAt = ""
    private disposed = false

    constructor(port: SoakGamePort, reportStore: SoakReportStore = soakReportStore, trendOptions: ResourceTrendOptions = defaultResourceTrendOptions) {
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
        this.backup = this.port.backupStorage()

        this.port.beginSession(this.baseFloor)
        this.port.enableMonitor()
        this.stopListeningRounds = this.port.onRoundResolved(this.onRoundResolved)

        this.setState({ status: "running", round: 0, totalRounds: rounds, victories: 0, defeats: 0 })
        this.scheduleNextRound()
        return true
    }

    /** Cancel a running soak: restores the save and reloads the scene. */
    cancel(): void {
        if (!this.isRunning) return
        this.finish("cancelled", true)
    }

    /**
     * Scene is shutting down: stop everything and put the save back, without
     * reloading (the scene is already going away).
     */
    dispose(): void {
        if (this.disposed) return
        if (this.isRunning) this.finish("cancelled", false)
        this.disposed = true
        this.subscribers.clear()
    }

    private scheduleNextRound() {
        if (this.state.round >= this.config.rounds) {
            this.finish("completed", true)
            return
        }

        this.schedule(0, () => {
            this.port.prepareRound(this.baseFloor)
            this.schedule(this.config.idleSettleMs, () => this.startRound())
        })
    }

    private startRound() {
        if (!this.port.isIdle()) {
            // Something else is resolving; try again after another settle window.
            this.schedule(this.config.idleSettleMs, () => this.startRound())
            return
        }

        const index = this.state.round
        const planned: SoakOutcome = index % 2 === 0 ? "victory" : "defeat"
        this.current = { round: index + 1, planned, outcome: null, forced: false, idle: this.port.capture(), combat: null, roundEnd: null }

        this.port.resetFrameWindow()
        this.port.startRound()

        this.schedule(this.config.combatWindowMs / 2, () => {
            if (this.current && this.port.isFighting()) this.current.combat = this.port.capture()
        })
        this.schedule(this.config.combatWindowMs, () => this.forcePlannedOutcome())
    }

    /** Force the planned outcome; retried while the fight goes on (e.g. a death spawned new units). */
    private forcePlannedOutcome() {
        const record = this.current
        if (!record || !this.port.isFighting()) return
        record.forced = true
        this.port.forceOutcome(record.planned)

        // Only retry for this same round; a resolution may already have started the next one.
        if (this.current !== record) return
        this.schedule(this.config.combatWindowMs / 2, () => {
            if (this.current === record) this.forcePlannedOutcome()
        })
    }

    private readonly onRoundResolved = (outcome: SoakOutcome) => {
        if (!this.isRunning || !this.current) return

        const record = this.current
        this.current = undefined
        this.cancelScheduled()

        record.outcome = outcome
        record.roundEnd = this.port.capture()
        this.rounds.push(record)

        this.setState({
            ...this.state,
            round: this.state.round + 1,
            victories: this.state.victories + (outcome === "victory" ? 1 : 0),
            defeats: this.state.defeats + (outcome === "defeat" ? 1 : 0),
        })

        this.scheduleNextRound()
    }

    private finish(status: "completed" | "cancelled", reload: boolean) {
        this.cancelScheduled()
        this.stopListeningRounds?.()
        this.stopListeningRounds = undefined
        this.current = undefined
        this.port.endSession()

        this.reportStore.set(this.buildReport(status))
        this.setState({ ...this.state, status })

        const backup = this.backup
        this.backup = null
        if (backup) this.port.restoreStorage(backup)
        if (reload) this.port.reloadScene()
    }

    private buildReport(status: "completed" | "cancelled"): SoakReport {
        const idlePoints = this.rounds.map((round) => snapshotTrendPoint(round.idle))
        const combatPoints = this.rounds.flatMap((round) => (round.combat ? [snapshotTrendPoint(round.combat)] : []))
        const roundEndPoints = this.rounds.flatMap((round) => (round.roundEnd ? [snapshotTrendPoint(round.roundEnd)] : []))

        const idle = analyzeResourceTrends(idlePoints, this.trendOptions)
        const combat = analyzeResourceTrends(combatPoints, this.trendOptions)
        const roundEnd = analyzeResourceTrends(roundEndPoints, this.trendOptions)
        const flagged = (results: ResourceTrendResult[]) => results.filter((result) => result.persistentGrowth).map((result) => result.metric)

        return {
            reportVersion: 1,
            status,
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
            },
            rounds: this.rounds,
            trends: { idle, combat, roundEnd },
            persistentGrowth: { idle: flagged(idle), combat: flagged(combat), roundEnd: flagged(roundEnd) },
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
