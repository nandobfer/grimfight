/**
 * Phaser's TweenManager (3.90) measures its own delta with `Date.now()` against
 * `prevTime`/`startTime` instead of the scene delta. While the game is paused (menu) or
 * the tab is hidden no update runs, so on the first update after resuming the manager
 * would advance every tween by the whole paused interval (up to its lag limit, then a
 * smaller skip). Combat tweens with gameplay effects (dashes that land damage on
 * completion) would then finish "during" the pause while the combat clock did not move.
 *
 * This compensator records when the game was suspended and, on resume, shifts both
 * reference times by the paused interval: the manager's time keeps counting from where
 * it stopped, as the combat clock does. It never touches `timeScale`, so the speed is
 * not applied twice.
 *
 * Phaser-free: the clock and the manager fields are injected.
 */
export interface TweenClockLike {
    startTime: number
    prevTime: number
}

export class TweenPauseCompensator {
    private suspendedAt?: number

    constructor(private readonly now: () => number = () => Date.now()) {}

    get isSuspended(): boolean {
        return this.suspendedAt !== undefined
    }

    /** Called when the game stops updating (pause or hidden tab). Keeps the first instant. */
    suspend(): void {
        if (this.suspendedAt === undefined) this.suspendedAt = this.now()
    }

    /**
     * Called when updates resume. `stillSuspended` covers a hidden tab becoming visible
     * while the game is still paused by the menu: the gap so far is excluded and the
     * suspension keeps being tracked from now on.
     *
     * @returns the excluded interval in ms.
     */
    resume(clock: TweenClockLike, stillSuspended = false): number {
        if (this.suspendedAt === undefined) return 0

        const now = this.now()
        const gap = Math.max(0, now - this.suspendedAt)
        clock.startTime += gap
        clock.prevTime += gap
        this.suspendedAt = stillSuspended ? now : undefined
        return gap
    }

    reset(): void {
        this.suspendedAt = undefined
    }
}
