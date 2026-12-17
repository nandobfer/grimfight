import { creatureAnimationKey } from "../visual/CreatureAnimationLibrary"
import { LPC_SPELLCASTER_ANIMATIONS } from "../visual/LpcSpellcasterLayout"
import { Character } from "./Character"

/**
 * Character whose legacy LPC sheet plays a single spellcast attack (`attacking`) and the shoot row
 * as `casting` (`LpcSpellcasterLayout`), while its rig atlas brings the two standard attacks
 * (Megumin, GRI-50; Melo, GRI-67). Only one of the two visuals is registered per page load, so the
 * animation that exists decides which contract plays.
 */
export abstract class LpcSpellcasterCharacter extends Character {
    /** Atlas attack played next: the two clips alternate, so no gameplay random number is drawn. */
    private nextAttackVariant: 1 | 2 = 1

    /**
     * The legacy sheet plays its one spellcast attack. The atlas attacks alternate per instance
     * instead of drawing from the shared `Phaser.Math.RND` (which also rolls loot), so the visual
     * choice never shifts it.
     */
    override getAttackingAnimation(): string {
        if (this.scene.anims.exists(creatureAnimationKey(this.getAnimationTextureName(), "attacking", this.facing))) return "attacking"
        const variant = this.nextAttackVariant
        this.nextAttackVariant = variant === 1 ? 2 : 1
        return `attacking${variant}`
    }

    /** Legacy LPC visual only: the atlas brings its own attacks and impact frames. */
    override extractAttackingAnimation() {
        const { attacking, casting } = LPC_SPELLCASTER_ANIMATIONS
        this.attackAnimationImpactFrame = attacking.impactFrame
        this.extractAnimationsFromSpritesheet("attacking", attacking.startingFrame, attacking.usedFramesPerRow)
        this.extractAnimationsFromSpritesheet("casting", casting.startingFrame, casting.usedFramesPerRow)
    }
}
