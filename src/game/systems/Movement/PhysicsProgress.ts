/**
 * Cumulative time simulated by completed Arcade physics steps (Phaser-free).
 *
 * Arcade runs a fixed step: on a display faster than the step rate some rendered frames
 * run no step and bodies do not move. The avoidance "held in place" check compares
 * displacement with this time, so a frame without a step is never read as a unit being
 * blocked. The scene feeds it from the world's step event (`worldstep`, delta in seconds).
 */
/** Arcade's `Phaser.Physics.Arcade.Events.WORLD_STEP` (the delta it carries is in seconds). */
export const WORLD_STEP_EVENT = "worldstep"

export class PhysicsProgress {
    private elapsedMs = 0

    get nowMs(): number {
        return this.elapsedMs
    }

    /** One completed physics step of `deltaSeconds` simulated seconds. */
    step(deltaSeconds: number): void {
        if (Number.isFinite(deltaSeconds) && deltaSeconds > 0) this.elapsedMs += deltaSeconds * 1000
    }

    reset(): void {
        this.elapsedMs = 0
    }
}
