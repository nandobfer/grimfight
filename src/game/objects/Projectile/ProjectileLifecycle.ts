/**
 * Phaser-free lifecycle controller shared by every `Projectile`.
 *
 * It owns the flight safety timer, the wall linger timer and the list of
 * disposers (colliders, listeners, tweens, lights, callbacks) so a projectile
 * always ends in a predictable way and releases everything exactly once.
 */

export interface ProjectileTimerHandle {
    getRemaining?(): number
    remove(dispatchCallback?: boolean): void
}

export interface ProjectileScheduler {
    delayedCall(delayMs: number, callback: () => void): ProjectileTimerHandle
}

export type ProjectileDisposer = () => void

/** What a projectile does when it touches an arena wall. */
export type ProjectileWallPolicy = "destroy" | "stick"

/** Extra room over the arena's longest straight line before a flight is cut. */
export const PROJECTILE_FLIGHT_DISTANCE_MARGIN = 1.5
/** Shortest flight a projectile is ever allowed, so very fast shots still land. */
export const PROJECTILE_MIN_FLIGHT_MS = 500
/** Flight used when speed or distance cannot produce a meaningful limit. */
export const PROJECTILE_FALLBACK_FLIGHT_MS = 6000
/** How long a projectile stuck in a wall stays visible before vanishing. */
export const PROJECTILE_WALL_LINGER_MS = 600
export const DEFAULT_PROJECTILE_SPEED = 500

export function flightDistance(scene?: {
    arena?: {width:number; height:number}
    cameras?: {main?: {width:number; height:number}}
}): number {
    const arena=scene?.arena
    if(arena) return Math.hypot(Math.max(768,arena.width),Math.max(768,arena.height))
    const camera=scene?.cameras?.main
    return camera ? Math.hypot(camera.width,camera.height) : 0
}

/** Safety duration of a single flight leg, derived from the distance it may cover. */
export function projectileFlightLimitMs(speed: number, maxDistance: number): number {
    if (!Number.isFinite(speed) || speed <= 0 || !Number.isFinite(maxDistance) || maxDistance <= 0) {
        return PROJECTILE_FALLBACK_FLIGHT_MS
    }

    return Math.max(PROJECTILE_MIN_FLIGHT_MS, ((maxDistance * PROJECTILE_FLIGHT_DISTANCE_MARGIN) / speed) * 1000)
}

export function resolveWallPolicy(destroyOnWallHit: boolean): ProjectileWallPolicy {
    return destroyOnWallHit ? "destroy" : "stick"
}

export class ProjectileLifecycle {
    private readonly disposers: ProjectileDisposer[] = []
    get remaining(){return this.flightTimer?.getRemaining?.()}
    private flightTimer?: ProjectileTimerHandle
    private lingerTimer?: ProjectileTimerHandle
    private isDisposed = false
    private wallHit = false

    constructor(
        private readonly scheduler: ProjectileScheduler | undefined,
        private readonly onExpire: () => void
    ) {}

    get disposed(): boolean {
        return this.isDisposed
    }

    get hasHitWall(): boolean {
        return this.wallHit
    }

    get pendingTimers(): number {
        return (this.flightTimer ? 1 : 0) + (this.lingerTimer ? 1 : 0)
    }

    /** Registers a cleanup step. After disposal it runs immediately so nothing leaks. */
    track(disposer: ProjectileDisposer): void {
        if (this.isDisposed) {
            runSafely(disposer)
            return
        }

        this.disposers.push(disposer)
    }

    /** Arms the safety limit of a flight leg, replacing the previous one (ricochets re-arm). */
    armFlight(delayMs: number): void {
        if (this.isDisposed || this.wallHit) return

        this.clearFlight()
        const timer = this.scheduler?.delayedCall(delayMs, () => {
            if (this.flightTimer !== timer) return
            this.flightTimer = undefined
            this.onExpire()
        })
        this.flightTimer = timer
    }

    /** Returns true only for the first wall contact of a live projectile. */
    claimWallHit(): boolean {
        if (this.isDisposed || this.wallHit) return false

        this.wallHit = true
        return true
    }

    /** Ends the flight and schedules the final disposal after a short linger. */
    armLinger(delayMs: number): void {
        if (this.isDisposed) return

        this.clearFlight()
        this.lingerTimer?.remove(false)
        const timer = this.scheduler?.delayedCall(delayMs, () => {
            if (this.lingerTimer !== timer) return
            this.lingerTimer = undefined
            this.onExpire()
        })
        this.lingerTimer = timer
    }

    /** Idempotent: removes timers and runs every disposer once, newest first. */
    dispose(): void {
        if (this.isDisposed) return
        this.isDisposed = true

        this.clearFlight()
        this.lingerTimer?.remove(false)
        this.lingerTimer = undefined

        const disposers = this.disposers.splice(0).reverse()
        for (const disposer of disposers) {
            runSafely(disposer)
        }
    }

    private clearFlight(): void {
        this.flightTimer?.remove(false)
        this.flightTimer = undefined
    }
}

function runSafely(disposer: ProjectileDisposer): void {
    try {
        disposer()
    } catch {
        // A failing cleanup step must not stop the others from running.
    }
}
