import { releaseDynamicLight } from "../systems/Graphics/SceneGraphics"
import { Lifetime, type LifetimeEmitter } from "../tools/Lifetime"

/** Minimal event bus surface (Phaser's EventBus or a test emitter). */
export type FxStateBus = LifetimeEmitter

/** Minimal scene clock surface (Phaser's `scene.time` or a test clock). */
export interface FxClock {
    delayedCall(delayMs: number, callback: () => void): { remove(dispatchCallback?: boolean): void }
}

/**
 * Owns an FX's end conditions and resources, without Phaser:
 * - ends the FX when the round returns to idle;
 * - optional maximum lifetime, so the FX always ends by itself;
 * - disposers (light, tween, update listeners...) released exactly once.
 */
export class FxLifecycle {
    private timer?: { remove(dispatchCallback?: boolean): void }
    /** Owned resources, released once and in reverse order through the shared `Lifetime`. */
    private readonly resources = new Lifetime()
    private started = false

    constructor(
        private readonly bus: FxStateBus,
        private readonly end: () => void
    ) {}

    private readonly onGameState = (state: string) => {
        if (state === "idle") this.end()
    }

    get isReleased() {
        return this.resources.disposed
    }

    start() {
        if (this.started || this.isReleased) return
        this.started = true
        this.resources.on(this.bus, "gamestate", this.onGameState)
    }

    setMaxLifetime(clock: FxClock, maxLifetimeMs: number) {
        if (this.isReleased) return
        if (this.timer) {
            this.timer.remove(false)
        } else {
            this.resources.add(() => {
                this.timer?.remove(false)
                this.timer = undefined
            })
        }
        this.timer = clock.delayedCall(maxLifetimeMs, () => this.end())
    }

    /** One-shot callback cancelled if the FX is released before it fires. */
    delayedCall(clock: FxClock, delayMs: number, callback: () => void) {
        return this.resources.delayedCall(clock, delayMs, callback)
    }

    addDisposer(dispose: () => void) {
        this.resources.add(dispose)
    }

    release() {
        this.resources.dispose()
    }
}

export interface LightResourceScene<L, T> {
    events: {
        on(event: "update", handler: () => void): unknown
        off(event: "update", handler: () => void): unknown
    }
    tweens: { remove(tween: T): unknown }
    lights?: { removeLight(light: L): unknown } | null
}

/**
 * Wires an FX light: optionally follows the FX on every scene update and, when the lifecycle is
 * released (animation end, round end, max lifetime or destroy), stops and removes the tween (when
 * the graphics profile animates lights), gives the light back to the scene budget and removes the
 * update listener.
 */
export function registerLightResources<L, T extends { stop(): unknown }>(
    lifecycle: FxLifecycle,
    scene: LightResourceScene<L, T>,
    light: L,
    tween: T | undefined,
    onUpdate: (() => void) | undefined,
    onReleased?: () => void
) {
    if (onUpdate) scene.events.on("update", onUpdate)
    lifecycle.addDisposer(() => {
        if (onUpdate) scene.events.off("update", onUpdate)
        if (tween) {
            tween.stop()
            scene.tweens.remove(tween)
        }
        releaseDynamicLight(scene, light as unknown as Phaser.GameObjects.Light)
        onReleased?.()
    })
}
