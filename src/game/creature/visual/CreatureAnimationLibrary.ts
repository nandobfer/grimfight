/**
 * Creature animations are shared definitions: each visual registers one animation per
 * action and direction in the game-wide animation manager, and every copy of that visual
 * plays it. Progress, speed (`play` config) and events stay per sprite, in its own
 * `AnimationState`, so copies never interfere with each other.
 *
 * Never mutate a shared `Animation` (frameRate, repeat, duration...): per-play changes go
 * through the `play` config of the sprite that needs them.
 */

export interface CreatureAnimationFrame {
    key?: string
    frame?: string | number
}

export interface CreatureAnimationConfig {
    key: string
    frames: CreatureAnimationFrame[]
    frameRate: number
    repeat: number
    yoyo?: boolean
}

/** The subset of `Phaser.Animations.AnimationManager` the library needs. */
export interface CreatureAnimationManager {
    exists(key: string): boolean
    get(key: string): Phaser.Animations.Animation
    create(config: Phaser.Types.Animations.Animation): Phaser.Animations.Animation | false
}

export function creatureAnimationKey(identifier: string, action: string, direction: string): string {
    return `${identifier}-${action}-${direction}`
}

interface RegisteredAnimation {
    animation: Phaser.Animations.Animation
    signature: string
}

/** Animations this library registered (instance and signature), per animation manager (game). */
const registered = new WeakMap<object, Map<string, RegisteredAnimation>>()

function signature(frames: readonly CreatureAnimationFrame[], frameRate: number, repeat: number, yoyo: boolean): string {
    return JSON.stringify({
        frames: frames.map((frame) => [frame.key ?? "", String(frame.frame ?? 0)]),
        frameRate,
        repeat,
        yoyo,
    })
}

function configSignature(config: CreatureAnimationConfig): string {
    return signature(config.frames, config.frameRate, config.repeat, config.yoyo ?? false)
}

function animationSignature(animation: Phaser.Animations.Animation): string {
    const frames = animation.frames.map((frame) => ({ key: frame.textureKey, frame: frame.textureFrame }))
    return signature(frames, animation.frameRate, animation.repeat, animation.yoyo)
}

function conflict(key: string): Error {
    return new Error(`Creature animation "${key}" already exists with a different configuration: give this variant its own key.`)
}

/**
 * Returns the shared animation for `config.key`, creating it only the first time. A key that
 * already exists with another configuration is a programming error (two variants sharing a
 * key would silently play each other's frames), so it throws.
 */
export function ensureCreatureAnimation(manager: CreatureAnimationManager, config: CreatureAnimationConfig): Phaser.Animations.Animation {
    let known = registered.get(manager)
    if (!known) {
        known = new Map()
        registered.set(manager, known)
    }

    const expected = configSignature(config)
    const recorded = known.get(config.key)

    if (manager.exists(config.key)) {
        const existing = manager.get(config.key)
        // The same instance this library registered: compare with what was asked then
        // (missing textures shorten the live frames). Any other instance under the key (created
        // elsewhere, or replaced after a removal): compare with the live definition itself.
        const signature = recorded?.animation === existing ? recorded.signature : animationSignature(existing)
        if (signature !== expected) throw conflict(config.key)
        known.set(config.key, { animation: existing, signature: expected })
        return existing
    }

    const animation = manager.create({
        key: config.key,
        frames: config.frames,
        frameRate: config.frameRate,
        repeat: config.repeat,
        yoyo: config.yoyo ?? false,
    })
    if (!animation) throw conflict(config.key)

    known.set(config.key, { animation, signature: expected })
    return animation
}
