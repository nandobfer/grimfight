/**
 * Keeps the Arcade physics step in sync with the display (GRI-23).
 *
 * Arcade runs a fixed step (60 Hz by default). On a faster display most rendered
 * frames would show bodies that did not move, so motion judders even when the
 * game renders at the display rate. The controller feeds the loop's raw frame
 * interval to a `RefreshRateEstimator` once per game step and, only when the
 * confirmed rate changes, applies it with `world.setFPS`. The step stays fixed,
 * so game speed (`world.timeScale`) keeps working and simulated time per real
 * second does not depend on the rate.
 *
 * Pausing (menu), hiding the tab and coming back reset the estimator window, so
 * the gap and the browser's ramp-up never become a rate.
 *
 * Phaser-free: the game events, loop and physics world are injected.
 */

import { DEFAULT_PHYSICS_HZ, MAX_PHYSICS_HZ, MIN_PHYSICS_HZ } from "./FramePacing"
import { RefreshRateEstimator } from "./RefreshRateEstimator"

export const GAME_POST_STEP_EVENT = "poststep"
/** Phaser.Core.Events: PAUSE/RESUME are emitted by `game.pause/resume` and by hiding/showing the tab. */
export const GAME_PAUSE_EVENTS: readonly string[] = Object.freeze(["pause", "resume", "hidden", "visible"])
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

export interface PhysicsWorldRateLike {
    readonly fps: number
    setFPS(framerate: number): unknown
}

export interface PhysicsRateHost {
    gameEvents: GameEventsLike
    /** Phaser TimeStep: `rawDelta` is the real interval between frames. */
    loop: { rawDelta: number }
    world: PhysicsWorldRateLike
}

/** Physics rate for a confirmed display rate (default while unknown), clamped to the supported range. */
export function physicsRateFor(displayHz: number | null): number {
    if (displayHz === null || !Number.isFinite(displayHz) || displayHz <= 0) return DEFAULT_PHYSICS_HZ
    return Math.min(MAX_PHYSICS_HZ, Math.max(MIN_PHYSICS_HZ, Math.round(displayHz)))
}

export class PhysicsRateController {
    private readonly host: PhysicsRateHost
    private readonly estimator: RefreshRateEstimator
    private installed = true

    /**
     * @param estimator Shared across scene restarts so a restarted scene starts at the
     *   rate already measured instead of the default.
     */
    constructor(host: PhysicsRateHost, estimator: RefreshRateEstimator = new RefreshRateEstimator()) {
        this.host = host
        this.estimator = estimator

        host.gameEvents.on(GAME_POST_STEP_EVENT, this.onPostStep)
        for (const event of GAME_PAUSE_EVENTS) host.gameEvents.on(event, this.onPauseOrResume)

        // A fresh scene must not measure across the restart gap.
        estimator.reset()
        this.apply()
    }

    get isInstalled(): boolean {
        return this.installed
    }

    /** Confirmed delivered cadence (what the physics step follows), or null while still measuring. */
    get refreshHz(): number | null {
        return this.estimator.stableHz
    }

    /** Reference display rate (highest confirmed cadence), used for the frame budget and drops. */
    get referenceHz(): number | null {
        return this.estimator.referenceHz
    }

    /** Physics steps per second currently applied to the world. */
    get physicsHz(): number {
        return this.host.world.fps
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
        this.host.gameEvents.off(GAME_POST_STEP_EVENT, this.onPostStep)
        for (const event of GAME_PAUSE_EVENTS) this.host.gameEvents.off(event, this.onPauseOrResume)
    }

    private apply() {
        const hz = physicsRateFor(this.estimator.stableHz)
        if (this.host.world.fps !== hz) this.host.world.setFPS(hz)
    }

    private readonly onPostStep = () => {
        if (this.estimator.push(this.host.loop.rawDelta)) this.apply()
    }

    private readonly onPauseOrResume = () => {
        this.estimator.reset()
    }
}
