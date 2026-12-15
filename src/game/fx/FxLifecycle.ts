import { releaseDynamicLight } from "../systems/Graphics/SceneGraphics"

/** Minimal event bus surface (Phaser's EventBus or a test emitter). */
export interface FxStateBus {
    on(event: "gamestate", handler: (state: string) => void): unknown
    off(event: "gamestate", handler: (state: string) => void): unknown
}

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
    private disposers: Array<() => void> = []
    private started = false
    private released = false

    constructor(
        private readonly bus: FxStateBus,
        private readonly end: () => void
    ) {}

    private readonly onGameState = (state: string) => {
        if (state === "idle") this.end()
    }

    get isReleased() {
        return this.released
    }

    start() {
        if (this.started || this.released) return
        this.started = true
        this.bus.on("gamestate", this.onGameState)
    }

    setMaxLifetime(clock: FxClock, maxLifetimeMs: number) {
        if (this.released) return
        this.timer?.remove(false)
        this.timer = clock.delayedCall(maxLifetimeMs, () => this.end())
    }

    addDisposer(dispose: () => void) {
        if (this.released) {
            dispose()
            return
        }
        this.disposers.push(dispose)
    }

    release() {
        if (this.released) return
        this.released = true

        this.bus.off("gamestate", this.onGameState)
        this.timer?.remove(false)
        this.timer = undefined

        const disposers = this.disposers
        this.disposers = []
        for (const dispose of disposers) {
            try {
                dispose()
            } catch {}
        }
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
