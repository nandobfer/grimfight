import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { RNG } from "../../tools/RNG"
import { LPC_SHOOT_ATTACK_ROWS, LPC_SPRITESHEET_SHOOT_ANIMATION } from "../visual/LpcSpritesheetLayout"
import { Monster } from "./Monster"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class Demonic extends Monster {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 300,
        baseAttackDamage: 50,
        baseAttackSpeed: 0.75,
        baseAttackRange: 3,
        baseMaxMana: 150,
        baseManaPerAttack: 0,
        baseManaPerSecond: 20,
    }

    constructor(scene: Game) {
        super(scene, "demonic")
        this.preferredPosition = "back"
        this.attackAnimationImpactFrame = LPC_SPRITESHEET_SHOOT_ANIMATION.impactFrame
    }

    /** Legacy LPC sheet only (the rig atlas brings its own attacks): both attacks throw from the shooting row. */
    override extractAttackingAnimation() {
        for (const [key, row] of Object.entries(LPC_SHOOT_ATTACK_ROWS)) {
            this.extractAnimationsFromSpritesheet(key, row.startingFrame, row.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(key, row.impactFrame)
        }
    }

    override landAttack(target = this.target) {
        if (!target || !this?.active) return

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        fireball.fire(target)
    }

    override castAbility(): void {
        this.casting = true

        const targets = 5
        const enemies = this.scene.playerTeam.getChildren(true, true)

        for (let i = 1; i <= targets; i++) {
            this.scene.scheduleRoundCall(i * 200, () => {
                const target = RNG.pick(enemies)
                if (!target || !this?.active) return
                const fireball = new Fireball(this.scene, this.x, this.y, this)
                fireball.onHit = (target) => {
                    const { value, crit } = this.calculateDamage(this.abilityPower * 0.5)
                    target.takeDamage(value, this, "fire", crit)
                    fireball.destroy()
                }
                fireball.fire(target)
            })
        }

        this.casting = false
    }
}
