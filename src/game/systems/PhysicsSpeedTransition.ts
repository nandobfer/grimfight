/**
 * Arcade physics (Phaser 3.90, `World.update`) accumulates the raw frame delta in
 * `_elapsed` and consumes it in fixed steps of `_frameTimeMS * timeScale` raw ms; each
 * step simulates `_frameTimeMS` of physics time. The game speed is applied through
 * `timeScale = 1 / speed`.
 *
 * The leftover in `_elapsed` was measured at the previous speed (the combat clock has
 * already counted it that way). Changing `timeScale` without converting it would replay
 * that real time at the new speed: e.g. 14 ms waiting at 1x would become 56 ms of motion
 * at 4x. Converting the leftover keeps its simulated length across the transition.
 *
 * Phaser-free so it can be unit tested in Node.
 */
export interface ArcadeWorldTimingLike {
    timeScale: number
    _elapsed?: number
}

/** Raw leftover that keeps the same simulated time once the step size changes. */
export function rescaleFixedStepRemainder(elapsedRawMs: number, previousTimeScale: number, nextTimeScale: number): number {
    if (!Number.isFinite(elapsedRawMs) || elapsedRawMs <= 0) return 0
    if (!(previousTimeScale > 0) || !(nextTimeScale > 0) || !Number.isFinite(previousTimeScale) || !Number.isFinite(nextTimeScale)) {
        return elapsedRawMs
    }
    return elapsedRawMs * (nextTimeScale / previousTimeScale)
}

/** Applies a new physics time scale preserving the pending step fraction in simulated time. */
export function applyPhysicsTimeScale(world: ArcadeWorldTimingLike, nextTimeScale: number): void {
    if (typeof world._elapsed === "number") {
        world._elapsed = rescaleFixedStepRemainder(world._elapsed, world.timeScale, nextTimeScale)
    }
    world.timeScale = nextTimeScale
}

/**
 * Most simulated milliseconds Arcade can turn into motion in the current frame, read before
 * its update: the frame plus the balance really pending in `_elapsed`. That balance may exceed
 * one current step, since `setFPS` shortens the step without touching it.
 * Without a readable balance, `fallbackMs` stands in for it.
 */
export function pendingPhysicsMs(world: ArcadeWorldTimingLike | undefined, frameDeltaMs: number, fallbackMs: number): number {
    const elapsed = world?._elapsed
    if (typeof elapsed !== "number" || !Number.isFinite(elapsed)) return frameDeltaMs + fallbackMs
    const scale = world!.timeScale
    return frameDeltaMs + Math.max(0, elapsed) / (Number.isFinite(scale) && scale > 0 ? scale : 1)
}
