/**
 * CombatClock is the single source of simulated time for per-frame game rules.
 *
 * Phaser already scales scene timers (`time.timeScale`), Arcade physics
 * (`world.timeScale`), tweens and animations when the game speed changes, but the
 * `delta` handed to scene `update` listeners and to `Group` children is the raw
 * frame interval, and `scene.time.now` is the real loop time (it keeps counting
 * while the game is paused). Rules that integrate time themselves (resource regen,
 * status effects, channels, periodic pulses, manual displacement, cooldowns) read
 * this clock instead, so they advance together with everything Phaser scales.
 *
 * The scene advances it once per frame, before any update listener runs, with the
 * same smoothed delta Phaser hands to its own clock. It is not capped separately:
 * a private cap would make rules drift from timers and physics again. A paused
 * game delivers no frames, so the clock does not advance during the pause.
 *
 * Phaser-free so it can be unit tested in a plain Node environment.
 */
export class CombatClock {
    private currentSpeed = 1
    private frameDelta = 0
    private elapsed = 0

    /** Effective game speed applied to the next frames. */
    get speed(): number {
        return this.currentSpeed
    }

    /** Simulated milliseconds covered by the current frame. */
    get frameDeltaMs(): number {
        return this.frameDelta
    }

    /** Simulated milliseconds since the clock was created or reset. Never decreases. */
    get nowMs(): number {
        return this.elapsed
    }

    /** Speed change takes effect on the next `advance`, like Phaser's `timeScale`. */
    setSpeed(factor: number): void {
        this.currentSpeed = Number.isFinite(factor) && factor > 0 ? factor : 1
    }

    /**
     * Start a new frame from the raw frame interval.
     *
     * @returns the simulated delta of this frame.
     */
    advance(rawDeltaMs: number): number {
        const raw = Number.isFinite(rawDeltaMs) && rawDeltaMs > 0 ? rawDeltaMs : 0
        this.frameDelta = raw * this.currentSpeed
        this.elapsed += this.frameDelta
        return this.frameDelta
    }

    /** Clear the elapsed time (scene restart). Speed is kept. */
    reset(): void {
        this.frameDelta = 0
        this.elapsed = 0
    }
}

/** Minimal shape a scene exposes for combat-time consumers. */
export interface CombatClockHost {
    combatClock?: CombatClock
}

/**
 * Simulated delta of the current frame for a scene. Falls back to the given raw
 * delta when the scene has no combat clock (isolated tests, non-game scenes).
 */
export function combatDelta(scene: CombatClockHost | undefined, fallbackDelta = 0): number {
    return scene?.combatClock ? scene.combatClock.frameDeltaMs : fallbackDelta
}

/** Simulated current time for a scene, with a fallback for scenes without a combat clock. */
export function combatNow(scene: CombatClockHost | undefined, fallbackNow = 0): number {
    return scene?.combatClock ? scene.combatClock.nowMs : fallbackNow
}
