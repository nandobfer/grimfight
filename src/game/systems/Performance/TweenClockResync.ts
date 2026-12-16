/**
 * Keeps suspended time out of the tween clock (GRI-23).
 *
 * Phaser 3.90's TweenManager does not use the loop delta: every update it measures
 * `Date.now() - prevTime` and only skips gaps longer than its `maxLag`. While the game is
 * paused from the menu or the tab is hidden, the manager is not updated, so on return a
 * shorter gap is applied in one go and tweens (ability channels, casts, knockbacks) jump
 * ahead and may complete at once. The loop, the scene clock and the battle timer already
 * exclude that time; this listener does the same for the tweens: when the game resumes or
 * becomes visible, the elapsed gap is added to the manager's start time and its previous
 * time moves to now, so the next update only sees real frame time.
 *
 * Phaser-free: the game events, the tween manager and the clock are injected.
 */

export const GAME_RESUME_EVENTS: readonly string[] = Object.freeze(["resume", "visible"])
export const SCENE_SHUTDOWN_EVENT = "shutdown"
export const SCENE_DESTROY_EVENT = "destroy"

type Listener = (...args: never[]) => void

export interface GameEventsLike {
    on(event: string, fn: Listener, context?: unknown): unknown
    off(event: string, fn?: Listener, context?: unknown): unknown
}

export interface LifecycleEventsLike {
    once(event: string, fn: Listener, context?: unknown): unknown
    off(event: string, fn?: Listener, context?: unknown): unknown
}

/** The two fields of Phaser's TweenManager clock (`getDelta` reads them). */
export interface TweenClockLike {
    startTime: number
    prevTime: number
}

/** Shift a tween clock so the time since its last update is not played back. */
export function excludeSuspendedTime(clock: TweenClockLike, now: number): number {
    const gap = now - clock.prevTime
    if (!(gap > 0)) return 0
    clock.startTime += gap
    clock.prevTime = now
    return gap
}

export class TweenClockResync {
    private readonly gameEvents: GameEventsLike
    private readonly clock: () => TweenClockLike | undefined
    private readonly now: () => number
    private installed = true

    constructor(gameEvents: GameEventsLike, clock: () => TweenClockLike | undefined, now: () => number = () => Date.now()) {
        this.gameEvents = gameEvents
        this.clock = clock
        this.now = now
        for (const event of GAME_RESUME_EVENTS) gameEvents.on(event, this.onResume)
    }

    get isInstalled(): boolean {
        return this.installed
    }

    /** Uninstall on the scene's SHUTDOWN or DESTROY, whichever comes first (both subscriptions removed together). */
    bindLifecycle(events: LifecycleEventsLike, onUninstalled?: () => void): void {
        const handler = () => {
            events.off(SCENE_SHUTDOWN_EVENT, handler)
            events.off(SCENE_DESTROY_EVENT, handler)
            this.dispose()
            onUninstalled?.()
        }
        events.once(SCENE_SHUTDOWN_EVENT, handler)
        events.once(SCENE_DESTROY_EVENT, handler)
    }

    dispose(): void {
        if (!this.installed) return
        this.installed = false
        for (const event of GAME_RESUME_EVENTS) this.gameEvents.off(event, this.onResume)
    }

    private readonly onResume = () => {
        const clock = this.clock()
        if (clock) excludeSuspendedTime(clock, this.now())
    }
}
