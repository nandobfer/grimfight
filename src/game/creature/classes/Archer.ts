import { Arrow } from "../../objects/Projectile/Arrow"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { LPC_SPRITESHEET_SHOOT_ANIMATION } from "../visual/LpcSpritesheetLayout"
import { LAHERCE_VOLLEY_ARROWS, LAHERCE_VOLLEY_DAMAGE_RATIO, laherceVolleyAngles } from "./LaherceVolley"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Archer extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1,
        baseAttackDamage: 25,
        baseAttackRange: 4,
        baseMaxHealth: 200,
        abilityName: "Volley of arrows",
    }

    constructor(scene: Game, id: string) {
        super(scene, "laherce", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        const ratio = Math.round(LAHERCE_VOLLEY_DAMAGE_RATIO * 100)
        return `Fires ${LAHERCE_VOLLEY_ARROWS} arrows in a cone, each dealing [error.main:${Math.round(sheet.attackDamage * LAHERCE_VOLLEY_DAMAGE_RATIO)} (${ratio}% AD)] damage.`
    }

    /**
     * Legacy LPC sheet only (the rig atlas brings its own attacks): both attacks play the shoot row,
     * so the creature picks `attacking1`/`attacking2` like the others with either visual.
     */
    override extractAttackingAnimation() {
        const shoot = LPC_SPRITESHEET_SHOOT_ANIMATION
        for (const key of ["attacking1", "attacking2"] as const) {
            this.extractAnimationsFromSpritesheet(key, shoot.startingFrame, shoot.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(key, shoot.impactFrame)
        }
    }

    // levelUp(): void {
    //     super.levelUp()

    //     this.baseAttackDamage += 10
    // }

    override landAttack() {
        if (!this.target || !this?.active) return

        const arrow = new Arrow(this.scene, this.x, this.y, this)
        arrow.fire(this.target)
    }

    override castAbility(): void {
        if (!this.target) return

        this.casting = true

        const baseAngle = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y)

        for (const arrowAngle of laherceVolleyAngles(baseAngle)) {
            if (!this?.active) break

            const arrow = new Arrow(this.scene, this.x, this.y, this)
            arrow.onHit = (victim: Creature) => {
                const damage = this.calculateDamage(this.attackDamage * LAHERCE_VOLLEY_DAMAGE_RATIO)
                victim.takeDamage(damage.value, this, "normal", damage.crit, true, this.abilityName)
                arrow.destroy()
            }

            arrow.fireAtAngle(arrowAngle, this.x, this.y)
        }

        this.casting = false
    }
}
