import { FireEffect } from "../../fx/FireEffect"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { EventBus } from "../../tools/EventBus"
import { Lifetime } from "../../tools/Lifetime"
import { resolveBanguelaOrbTarget } from "./BanguelaOrbs"
import { Character } from "../character/Character"
import { LPC_SHOOT_CAST, LPC_SPELLCAST_ATTACK } from "../visual/LpcSpritesheetLayout"
import { creatureAnimationKey } from "../visual/CreatureAnimationLibrary"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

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

    constructor(scene: Game, id: string) {
        super(scene, "banguela", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Launches [info.main:${Math.floor(sheet.abilityPower * 0.05)} (5% AP)] fireballs at the target, each dealing [error.main:${Math.round(
            sheet.attackDamage * 1
        )} (100% AD)] damage.`
    }

    /**
     * The legacy LPC sheet attacks from its spellcast row (created by `extractAttackingAnimation`);
     * the rig atlas plays the two standard attacks. Read from the shared animations of the visual, not
     * from a field: the visual creates them inside the `Creature` constructor, before subclass fields exist.
     */
    override getAttackingAnimation(): string {
        const spellcast = LPC_SPELLCAST_ATTACK.key
        if (this.scene.anims.exists(creatureAnimationKey(this.getAnimationTextureName(), spellcast, this.facing))) return spellcast
        return super.getAttackingAnimation()
    }

    /** Only the legacy LPC sheet calls this; the rig atlas carries its own impact frames. */
    override extractAttackingAnimation() {
        this.attackAnimationImpactFrame = LPC_SPELLCAST_ATTACK.impactFrame
        this.extractAnimationsFromSpritesheet(LPC_SPELLCAST_ATTACK.key, LPC_SPELLCAST_ATTACK.startingFrame, LPC_SPELLCAST_ATTACK.usedFramesPerRow)
        this.extractAnimationsFromSpritesheet(LPC_SHOOT_CAST.key, LPC_SHOOT_CAST.startingFrame, LPC_SHOOT_CAST.usedFramesPerRow)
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
