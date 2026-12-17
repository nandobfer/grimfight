import { FireEffect } from "../../fx/FireEffect"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { Lifetime } from "../../tools/Lifetime"
import { resolveBanguelaOrbTarget } from "./BanguelaOrbs"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { creatureAnimationKey } from "../visual/CreatureAnimationLibrary"
import { LPC_SPELLCASTER_ANIMATIONS } from "../visual/LpcSpellcasterLayout"

export class Banguela extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 125,
        baseMaxHealth: 400,
        baseAttackDamage: 25,
        abilityName: "Flaming Orbs",
    }

    /** Atlas attack played next: the two clips alternate, so no gameplay random number is drawn. */
    private nextAttackVariant: 1 | 2 = 1

    constructor(scene: Game, id: string) {
        super(scene, "banguela", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Launches [info.main:${Math.floor(sheet.abilityPower * 0.05)} (5% AP)] fireballs at the target, each dealing [error.main:${Math.round(
            sheet.attackDamage * 1
        )} (100% AD)] damage.`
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

    /** Legacy LPC visual only (the spellcaster rows, as Megumin): the atlas brings its own attacks and impact frames. */
    override extractAttackingAnimation() {
        const { attacking, casting } = LPC_SPELLCASTER_ANIMATIONS
        this.attackAnimationImpactFrame = attacking.impactFrame
        this.extractAnimationsFromSpritesheet("attacking", attacking.startingFrame, attacking.usedFramesPerRow)
        this.extractAnimationsFromSpritesheet("casting", casting.startingFrame, casting.usedFramesPerRow)
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        fireball.damageType = "normal"
        fireball.fire(this.target)
    }

    override castAbility(multiplier = 1): void {
        this.casting = true

        const fireballsCount = Math.floor(this.abilityPower * 0.05)
        for (let count = 1; count <= fireballsCount; count++) {
            if (!this?.active) break
            this.prepareFlamingOrb()
        }

        this.casting = false
    }

    /**
     * Each prepared orb owns its spinning sprite, light, rotation tween, hidden fireball and
     * launch timer. If the target is lost, Banguela dies or the round ends before launch,
     * everything is released without firing.
     */
    private prepareFlamingOrb() {
        const { x, y } = this.randomPointAround()
        const lifetime = new Lifetime()

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        const releaseFireball = () => fireball.destroy(true)
        lifetime.add(releaseFireball)

        fireball.onHit = (target) => {
            fireball.destroy(true)
            const { value, crit } = this.calculateDamage(this.attackDamage * 1)
            target.takeDamage(value, this, "fire", crit, true, this.abilityName)
        }

        const orb = new FireEffect(this.scene, x, y)
        orb.setApparentScale(0.075)
        orb.setOrigin(0.5, 0.5)
        this.scene.perRoundFx.add(orb)
        lifetime.add(() => {
            this.scene?.perRoundFx?.remove(orb, false, false)
            orb.destroy(true)
        })

        lifetime.addTween(this.scene.tweens.add({ targets: orb, duration: 45, angle: 360, repeat: -1, yoyo: false }))

        lifetime.addTimer(
            this.scene.time.delayedCall(Phaser.Math.FloatBetween(200, 1200), () => {
                const target = resolveBanguelaOrbTarget(this.active, this.target)
                if (!target) {
                    lifetime.dispose()
                    return
                }

                lifetime.release(releaseFireball)
                lifetime.dispose()
                fireball.fire(target, x, y)
            })
        )

        lifetime.bindTo(this, ["destroy", "died"])
        lifetime.listen(EventBus, "gamestate")
    }

}
