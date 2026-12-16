import { CreatureVisualRegistry } from "../visual/CreatureVisualRegistry"
import { creatureAnimationKey, ensureCreatureAnimation } from "../visual/CreatureAnimationLibrary"
import type { Creature } from "../Creature"
import type { Direction } from "./CreatureFacing"
import { lpcSpritesheetAnimation } from "../visual/LpcSpritesheetLayout"

const DIRECTIONS: Direction[] = ["up", "left", "down", "right"]

function scopedImpactKey(texture: string, animation: string): string {
    return `${texture}:${animation}`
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
export class CreatureAnimator {
    private readonly impactFrames = new Map<string, number>()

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
        let currentFrameCount = startingFrame
        const offsetFrames = totalFramesPerRow - usedFramesPerRow
        const animations: Phaser.Animations.Animation[] = []
        const manager = this.owner.scene.anims

        for (const direction of DIRECTIONS) {
            const animation = ensureCreatureAnimation(manager, {
                key: creatureAnimationKey(identifier, key, direction),
                frames: manager.generateFrameNumbers(texture, { start: currentFrameCount, end: currentFrameCount + usedFramesPerRow - 1 }),
                frameRate: usedFramesPerRow + 1,
                repeat: -1,
            })
            currentFrameCount += usedFramesPerRow + offsetFrames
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

        const onUpdate = (animation: Phaser.Animations.Animation, frame: Phaser.Animations.AnimationFrame) => {
            if (animation.key !== key) return

            if (frame.index === executeOnFrame) {
                callback()
            }
        }

        const cleanup = () => {
            owner.off("animationupdate", onUpdate)
            owner.off("animationcomplete", cleanup)
            owner.off("animationstop", cleanup)
            onCleanup?.()
        }

        owner.on("animationupdate", onUpdate)

        owner.play({ key: key, frameRate: anim.frames.length * owner.getAttackingSpeed(), repeat: 0 }, !override)

        owner.once("animationcomplete", cleanup)
        owner.once("animationstop", cleanup)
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
