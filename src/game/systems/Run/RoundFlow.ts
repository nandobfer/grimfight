import type { BattleTimer } from "../BattleTimer"

export type RoundState = "fighting" | "idle"
export type RoundOutcome = "victory" | "defeat"

/** What the round cycle needs from the scene. */
export interface RoundFlowHost {
    readonly state: RoundState
    /** Enters a state (the scene cancels preparation gestures and notifies listeners). */
    setState(state: RoundState): void
    battleTimer(): BattleTimer
    /** Re-applies the effective game speed (manual speed times the battle overtime multiplier). */
    applySpeed(): void
    updateTimerHud(): void
    /** Teams back to their starting state and the damage meter emptied, before a battle. */
    prepareBattle(): void
    /** Runs the callback after the current frame's actions (lethal blow and its follow-ups). */
    defer(callback: () => void): void
    /** Publishes the battle's final totals before the outcome changes the teams. */
    flushRoundTotals(): void
    isEnemyWiped(): boolean
    isPlayerWiped(): boolean
    /** Fired as soon as the outcome is decided, before rewards or penalties change the floor. */
    roundResolved(outcome: RoundOutcome): void
    onVictory(fastVictory: boolean): void
    onDefeat(): void
}

/**
 * Round cycle without Phaser: preparation (`idle`) → battle (`fighting`) → one resolution.
 *
 * The end of a battle is scheduled once (the state leaves `fighting` at once) and resolved after the
 * frame through a token. Resolving consumes the token, and a floor reset, a new run or a scene
 * restart drops it, so a late callback never resolves a battle twice or resolves the next one.
 * The battle timer only accelerates the game when time runs out; the battle still ends by
 * victory or defeat.
 */
export class RoundFlow {
    private roundId = 0
    private endToken = 0
    private pendingEnd?: number
    private endingRound = false
    private fastVictory = false

    constructor(private readonly host: RoundFlowHost) {}

    /** Battles started since the flow was created. */
    get startedRounds(): number {
        return this.roundId
    }

    /** Whether a battle end is waiting for its resolution. */
    get isEnding(): boolean {
        return this.endingRound
    }

    /**
     * Preparation (buy, sell, bench, drag, items, augments, a new battle) is only allowed outside
     * combat, and not while the end of the last battle waits for its resolution: the state is
     * already `idle` then, but the outcome has not been applied yet.
     */
    canPrepare(): boolean {
        return this.host.state === "idle" && !this.endingRound
    }

    /** Starts a battle from preparation. Returns whether it started. */
    start(): boolean {
        if (!this.canPrepare()) return false

        this.roundId += 1
        this.endingRound = false
        this.pendingEnd = undefined
        this.host.prepareBattle()
        this.host.setState("fighting")

        this.fastVictory = false
        this.host.battleTimer().start()
        this.host.applySpeed()
        this.host.updateTimerHud()
        return true
    }

    /** Schedules the end of the current battle once; the outcome is decided after the frame. */
    requestEnd(): void {
        if (this.endingRound || this.host.state !== "fighting") return
        this.endingRound = true

        // whether the battle ended within the time limit is captured before leaving fighting
        const timer = this.host.battleTimer()
        this.fastVictory = timer.isRunning && !timer.isExpired
        timer.stop()
        this.host.applySpeed()
        this.host.updateTimerHud()
        // combatants stop acting at once
        this.host.setState("idle")

        const token = ++this.endToken
        this.pendingEnd = token
        this.host.defer(() => this.resolve(token))
    }

    /** Advances the battle timer with real (unscaled) frame time while fighting. */
    tick(rawDeltaMs: number): void {
        if (this.host.state !== "fighting") return

        if (this.host.battleTimer().tick(rawDeltaMs)) {
            // battle time ran out: overtime speed
            this.host.applySpeed()
        }
        this.host.updateTimerHud()
    }

    /** Hands the fast-victory flag to the victory reward once. */
    consumeFastVictory(): boolean {
        const fast = this.fastVictory
        this.fastVictory = false
        return fast
    }

    /**
     * Back to a clean preparation (floor reset, new run): the timer is reset and a battle end still
     * waiting for its resolution is dropped.
     */
    reset(): void {
        this.abandonPending()
        this.host.battleTimer().reset()
        this.host.applySpeed()
        this.host.updateTimerHud()
    }

    /** Drops a pending battle end without touching the timer (also used on scene restart). */
    abandonPending(): void {
        this.pendingEnd = undefined
        this.endingRound = false
        this.fastVictory = false
    }

    private resolve(token: number): void {
        if (this.pendingEnd !== token) return
        this.pendingEnd = undefined

        try {
            this.host.flushRoundTotals()
            if (this.host.isEnemyWiped()) {
                this.host.roundResolved("victory")
                this.host.onVictory(this.consumeFastVictory())
            } else if (this.host.isPlayerWiped()) {
                this.host.roundResolved("defeat")
                this.host.onDefeat()
            }
        } finally {
            if (this.pendingEnd === undefined) this.endingRound = false
        }
    }
}
