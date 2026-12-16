import { Explosion } from "../../fx/Explosion"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { creatureAnimationKey } from "../visual/CreatureAnimationLibrary"
import { LPC_SPELLCASTER_ANIMATIONS } from "../visual/LpcSpellcasterLayout"

export class Mage extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 120,
        baseMaxHealth: 220,
        abilityName: "Explosion",
    }

    /** Atlas attack played next: the two clips alternate, so no gameplay random number is drawn. */
    private nextAttackVariant: 1 | 2 = 1

    constructor(scene: Game, id: string) {
        super(scene, "megumin", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Explodes the current target, dealing [info.main:${Math.round(sheet.abilityPower * 3)} (300% AP)] damage, plus [info.main:${Math.round(
            sheet.abilityPower
        )} (100% AP)] to adjacent enemies.`
    }

    /**
     * The legacy LPC sheet has one spellcast attack (`attacking`); the rig atlas has the two standard
     * attacks. Only one of the two visuals is registered per page load, so the animation that exists
     * decides which contract plays. The atlas attacks alternate per instance instead of drawing from
     * the shared `Phaser.Math.RND` (which also rolls loot), so the visual choice never shifts it.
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

    override landAttack() {
        if (!this.target || !this?.active) return

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        fireball.fire(this.target)
    }

    override castAbility(multiplier = 1): void {
        if (!this.target) return

        this.casting = true
        const { value: damage, crit } = this.calculateDamage(this.abilityPower * 3 * multiplier)

        try {
            this.target.takeDamage(damage, this, "fire", crit, true, this.abilityName)
            new Explosion(this, this.target, this.abilityPower, 2.5)
        } catch (error) {
            console.log(error)
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.mana = this.maxMana * 0.65
    }
}
