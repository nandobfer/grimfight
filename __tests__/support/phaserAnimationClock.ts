import { createRequire } from "node:module"

// Phaser's own AnimationState and Animation (plain CommonJS, no DOM), loaded past the runtime stub:
// they keep the frame clock (accumulator, next tick, skipped frames) exactly as the game does.
const require = createRequire(import.meta.url)
const AnimationState = require("phaser/src/animations/AnimationState.js") as new (parent: unknown) => Phaser.Animations.AnimationState
const Animation = require("phaser/src/animations/Animation.js") as new (manager: unknown, key: string, config: Phaser.Types.Animations.Animation) => Phaser.Animations.Animation

export interface AnimationClock {
    state: Phaser.Animations.AnimationState
    /** Game time advanced so far, in ms. */
    readonly now: number
    /** Advances the sprite's animation by `ms`, as one game step. */
    step(ms: number): void
}

/**
 * Gives `creature` a real Phaser animation state over the listed animations (key and frame count),
 * so its `play` and `animationupdate`/`animationcomplete` events follow Phaser's frame timing.
 */
export function installAnimationClock(creature: Pick<Phaser.GameObjects.Sprite, "emit">, animations: readonly { key: string; frames: number; frameRate?: number; repeat?: number }[]): AnimationClock {
    const textureManager = {
        exists: () => true,
        get: () => ({}),
        getFrame: (key: string, frame: string) => ({ name: frame, texture: { key }, customPivot: false }),
    }
    const registered = new Map<string, Phaser.Animations.Animation>()
    const manager = { textureManager, globalTimeScale: 1, get: (key: string) => registered.get(key), exists: (key: string) => registered.has(key), remove() {}, on() {}, off() {}, once() {}, getMix: () => 0 }
    for (const { key, frames, frameRate = 10, repeat = 0 } of animations) {
        registered.set(key, new Animation(manager, key, { frames: Array.from({ length: frames }, (_, index) => ({ key: "clock", frame: `${key}_${index}` })), frameRate, repeat }))
    }

    const sprite: Record<string, unknown> = {
        scene: { sys: { anims: manager } },
        isCropped: false,
        _originComponent: false,
        setVisible: () => sprite,
        setSizeToFrame: () => sprite,
        updateDisplayOrigin: () => sprite,
        emit: (event: string, ...args: unknown[]) => creature.emit(event, ...args),
    }
    const state = new AnimationState(sprite)
    Object.assign(creature, {
        anims: state,
        play: (config: string | Phaser.Types.Animations.PlayAnimationConfig, ignoreIfPlaying?: boolean) => {
            state.play(config, ignoreIfPlaying)
            return creature
        },
    })

    let now = 0
    return {
        state,
        get now() {
            return now
        },
        step(ms: number) {
            now += ms
            state.update(now, ms)
        },
    }
}
