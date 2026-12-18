import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { creatureAnimationKey, ensureCreatureAnimation } from "../visual/CreatureAnimationLibrary"
import type { Creature } from "../Creature"
import type { Direction } from "./CreatureFacing"
import { LPC_SHOOT_ATTACK_ROWS, lpcSpritesheetAnimation } from "../visual/LpcSpritesheetLayout"
import { spritesheetDirectionFrames } from "../visual/LegacyAttackSheets"

const DIRECTIONS: Direction[] = ["up", "left", "down", "right"]

function scopedImpactKey(texture: string, animation: string): string {
    return `${texture}:${animation}`
}

/** One LPC shot, exposed under both attack keys used by the rig. */
export function extractLpcShootAnimations(owner: Creature): void {
    for (const [key, row] of Object.entries(LPC_SHOOT_ATTACK_ROWS)) {
        owner.extractAnimationsFromSpritesheet(key, row.startingFrame, row.usedFramesPerRow)
        owner.setAttackAnimationImpactFrame(key, row.impactFrame)
    }
}

/** Walking and idle rows of the legacy LPC layout (attacks come from `Creature.extractAttackingAnimation`). */
export function extractLpcLoopAnimations(owner: Creature): void {
    for (const key of ["walking", "idle"] as const) {
        const animation = lpcSpritesheetAnimation(key)
        owner.extractAnimationsFromSpritesheet(key, animation.startingFrame, animation.usedFramesPerRow)
    }
}

/**
 * Sprite animations of a creature: shared definitions (one per visual, action and direction),
 * the looping idle/walk plays, one-shot plays with an impact frame (attacks, casts) and the
 * impact frame configured per attack animation. Overridable choices (texture name, attack
 * variant, attack speed) are always read from the creature.
 */
/** The one-shot play in progress: what `faceCurrentDirection` needs to carry it to another direction. */
interface OneShotPlay {
    key: string
    executeOnFrame: number
    callback: Function
    onCleanup?: Function
    frameRate: number
    /** Removes the play's listeners without running its cleanup. */
    detach: () => void
}

export class CreatureAnimator {
    private readonly impactFrames = new Map<string, number>()
    private oneShot?: OneShotPlay

    constructor(private readonly owner: Creature) {}

    /** Registered visual definition when there is one, otherwise the default spritesheet layout. */
    createAnimations() {
        const owner = this.owner
        const visual = CreatureVisualRegistry.get(owner.name)
        if (visual) {
            visual.createAnimations(owner)
            return
        }

        extractLpcLoopAnimations(owner)
        owner.extractAttackingAnimation()
    }

    /** Four directions of one action (up > left > down > right), shared by every copy of the visual. */
    extractFromSpritesheet(key: string, startingFrame: number, usedFramesPerRow: number, totalFramesPerRow: number, texture: string, identifier: string) {
        const animations: Phaser.Animations.Animation[] = []
        const manager = this.owner.scene.anims

        for (const [column, direction] of DIRECTIONS.entries()) {
            const animation = ensureCreatureAnimation(manager, {
                key: creatureAnimationKey(identifier, key, direction),
                frames: manager.generateFrameNumbers(texture, spritesheetDirectionFrames(startingFrame, usedFramesPerRow, totalFramesPerRow, column)),
                frameRate: usedFramesPerRow + 1,
                repeat: -1,
            })
            animations.push(animation)
        }

        return animations
    }

    /** Local animation of the sprite, or the shared one registered for its visual. */
    get(key: string): Phaser.Animations.Animation | undefined {
        const owner = this.owner
        return owner.anims.get(key) ?? (owner.scene.anims.exists(key) ? owner.scene.anims.get(key) : undefined)
    }

    /** `<visual>-<action>-<current facing>` */
    keyFor(action: string) {
        return `${this.owner.getAnimationTextureName()}-${action}-${this.owner.facing}`
    }

    idle() {
        this.owner.play(this.keyFor("idle"), true)
    }

    walk() {
        this.owner.play(this.keyFor("walking"), true)
    }

    stop() {
        this.owner.anims.stop()
    }

    /**
     * Plays `key` once at the creature's attack speed and calls `callback` on `executeOnFrame`.
     * Completing or stopping the animation removes the play's three listeners and runs the
     * cleanup once. A missing animation runs the callback and the cleanup at once, so the unit
     * never stays stuck mid-attack. Destroying the sprite drops its listeners with it.
     */
    playOnce(key: string, executeOnFrame: number, callback: Function, onCleanup?: Function, override?: boolean) {
        const owner = this.owner
        const anim = this.get(key)
        if (!anim) {
            console.warn(`Missing creature animation: ${key}`)
            callback()
            onCleanup?.()
            return
        }

        this.startOneShot(key, executeOnFrame, callback, onCleanup, { key, frameRate: anim.frames.length * owner.getAttackingSpeed(), repeat: 0 }, !override)
    }

    private startOneShot(key: string, executeOnFrame: number, callback: Function, onCleanup: Function | undefined, config: Phaser.Types.Animations.PlayAnimationConfig & { frameRate: number }, ignoreIfPlaying: boolean) {
        const owner = this.owner
        const onUpdate = (animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
            if (animation.key !== key) return

            if (frame.index === executeOnFrame) {
                callback()
            }
        }

        const detach = () => {
            owner.off("animationupdate", onUpdate)
            owner.off("animationcomplete", cleanup)
            owner.off("animationstop", cleanup)
            if (this.oneShot === play) this.oneShot = undefined
        }
        const cleanup = () => {
            detach()
            onCleanup?.()
        }
        const play: OneShotPlay = { key, executeOnFrame, callback, onCleanup, frameRate: config.frameRate, detach }

        owner.on("animationupdate", onUpdate)

        owner.play(config, ignoreIfPlaying)

        owner.once("animationcomplete", cleanup)
        owner.once("animationstop", cleanup)
        this.oneShot = play
    }

    /**
     * Turns the animation playing now toward the creature's current facing, on the same frame (for
     * an instant change of facing such as a teleport). A one-shot play keeps its speed, its pending
     * impact (fired at most once) and its cleanup; nothing is cut short or played again. The frame
     * clock carries over too: `play` restarts Phaser's per-frame accumulator, so the time already spent
     * on the frame is put back, also when the turn happens inside an `animationupdate` (where Phaser
     * still subtracts the tick that brought the frame once the listeners return).
     */
    faceCurrentDirection() {
        const owner = this.owner
        const current = owner.anims?.currentAnim
        const frame = owner.anims?.currentFrame
        if (!current || !frame || !owner.anims.isPlaying) return

        const prefix = `${owner.getAnimationTextureName()}-`
        const separator = current.key.lastIndexOf("-")
        if (!current.key.startsWith(prefix) || separator <= prefix.length) return
        const key = this.keyFor(current.key.slice(prefix.length, separator))
        const turned = this.get(key)
        if (key === current.key || !turned) return

        const startFrame = Math.min(frame.index, turned.frames.length) - 1
        const clock = { accumulator: owner.anims.accumulator, nextTick: owner.anims.nextTick }
        const play = this.oneShot
        if (play?.key === current.key) {
            play.detach()
            this.startOneShot(key, play.executeOnFrame, play.callback, play.onCleanup, { key, frameRate: play.frameRate, repeat: 0, startFrame }, false)
        } else {
            owner.play({ key, startFrame })
        }
        if (typeof clock.accumulator === "number" && typeof clock.nextTick === "number") {
            owner.anims.accumulator = clock.accumulator
            owner.anims.nextTick = clock.nextTick
        }
    }

    /** `texture` scopes the frame to one of the creature's textures (a form), leaving its own visual's frame alone. */
    setImpactFrame(animation: string, frame: number, texture?: string) {
        this.impactFrames.set(texture === undefined ? animation : scopedImpactKey(texture, animation), frame)
    }

    /** Impact frame for the texture the creature plays now, then the creature's own, then its default. */
    impactFrame(animation: string): number {
        return (
            this.impactFrames.get(scopedImpactKey(this.owner.getAnimationTextureName(), animation)) ??
            this.impactFrames.get(animation) ??
            this.owner.attackAnimationImpactFrame
        )
    }

}
