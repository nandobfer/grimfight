/**
 * Times the Arcade physics world without changing where it runs in the scene loop.
 *
 * Arcade registers `world.update` on the scene UPDATE event (and `world.postUpdate`
 * on POST_UPDATE) by function reference when the scene starts, so wrapping the
 * methods later has no effect, and re-registering them when the monitor opens
 * would move physics behind every game listener added meanwhile.
 *
 * Instead, the scene installs this dispatcher at the very start of `create`,
 * before any game listener exists: it turns off Arcade's own registration and
 * takes the same slot in the queue. The dispatcher always forwards to the world;
 * it only reads the clock while timing is enabled.
 *
 * Phaser-free: the scene event emitter and Arcade plugin are injected.
 */

export const SCENE_UPDATE_EVENT = "update"
export const SCENE_POST_UPDATE_EVENT = "postupdate"
export const SCENE_SHUTDOWN_EVENT = "shutdown"
export const SCENE_DESTROY_EVENT = "destroy"

type Listener = (...args: never[]) => void

export interface SceneEventsLike {
    on(event: string, fn: Listener, context?: unknown): unknown
    off(event: string, fn?: Listener, context?: unknown): unknown
    listeners(event: string): Function[]
}

export interface LifecycleEventsLike {
    once(event: string, fn: Listener, context?: unknown): unknown
    off(event: string, fn?: Listener, context?: unknown): unknown
}

export interface ArcadeWorldLike {
    update(time: number, delta: number): void
    postUpdate(): void
}

export interface ArcadePhysicsLike {
    world: ArcadeWorldLike
    disableUpdate(): void
}

export class PhysicsTimingDispatcher {
    /** Whether the dispatcher took the exact queue slot Arcade had (it was the last UPDATE listener). */
    readonly orderPreserved: boolean

    private readonly events: SceneEventsLike
    private readonly world: ArcadeWorldLike
    private readonly now: () => number
    private timing = false
    private frameMs = 0
    private installed = true

    constructor(events: SceneEventsLike, physics: ArcadePhysicsLike, now: () => number = () => performance.now()) {
        this.events = events
        this.world = physics.world
        this.now = now

        const updateListeners = events.listeners(SCENE_UPDATE_EVENT)
        const postUpdateListeners = events.listeners(SCENE_POST_UPDATE_EVENT)
        // Arcade's listeners are the last ones when nothing else registered after the physics plugin started.
        this.orderPreserved =
            updateListeners[updateListeners.length - 1] === this.world.update &&
            postUpdateListeners[postUpdateListeners.length - 1] === this.world.postUpdate

        physics.disableUpdate()
        events.off(SCENE_POST_UPDATE_EVENT, this.world.postUpdate as Listener, this.world)
        events.on(SCENE_UPDATE_EVENT, this.onUpdate)
        events.on(SCENE_POST_UPDATE_EVENT, this.onPostUpdate)
    }

    get isTiming(): boolean {
        return this.timing
    }

    get isInstalled(): boolean {
        return this.installed
    }

    setTiming(enabled: boolean): void {
        this.timing = enabled
        this.frameMs = 0
    }

    /** Physics time accumulated since the last call, then reset. */
    takeFrameTime(): number {
        const value = this.frameMs
        this.frameMs = 0
        return value
    }

    /**
     * Uninstall on the scene's SHUTDOWN or DESTROY, whichever comes first. Both
     * subscriptions are removed together, so a restart does not leave a stale DESTROY
     * listener holding the previous dispatcher and physics world.
     */
    bindLifecycle(events: LifecycleEventsLike, onUninstalled?: () => void): void {
        const handler = () => {
            events.off(SCENE_SHUTDOWN_EVENT, handler)
            events.off(SCENE_DESTROY_EVENT, handler)
            this.uninstall()
            onUninstalled?.()
        }
        events.once(SCENE_SHUTDOWN_EVENT, handler)
        events.once(SCENE_DESTROY_EVENT, handler)
    }

    /**
     * Remove the dispatcher's listeners. Called on scene SHUTDOWN/DESTROY, when the
     * Arcade plugin is shutting down too; Arcade registers its own listeners again
     * when the scene restarts, so nothing is re-added here.
     */
    uninstall(): void {
        if (!this.installed) return
        this.installed = false
        this.timing = false
        this.events.off(SCENE_UPDATE_EVENT, this.onUpdate)
        this.events.off(SCENE_POST_UPDATE_EVENT, this.onPostUpdate)
    }

    private readonly onUpdate = (time: number, delta: number) => {
        if (!this.timing) {
            this.world.update(time, delta)
            return
        }

        const start = this.now()
        this.world.update(time, delta)
        this.frameMs += this.now() - start
    }

    private readonly onPostUpdate = () => {
        if (!this.timing) {
            this.world.postUpdate()
            return
        }

        const start = this.now()
        this.world.postUpdate()
        this.frameMs += this.now() - start
    }
}
