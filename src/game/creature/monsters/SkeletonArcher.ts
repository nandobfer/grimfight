import { attackVariantAt } from "../AttackVariant"
import { Arrow } from "../../objects/Projectile/Arrow"
import type { Creature } from "../Creature"
import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class SkeletonArcher extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 300,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.75,
        baseAttackRange: 4,
        abilityName: "Piercing Shot",
    }

    constructor(scene: Game) {
        super(scene, "skeleton_archer")
        this.preferredPosition = "back"
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        this.shoot(target)
    }

    private shoot(target: Creature, piercing = false) {
        const arrow = new Arrow(this.scene, this.x, this.y, this, piercing ? "piercing" : "basic")
        arrow.fire(target)
        return arrow
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        const arrow = this.shoot(this.target, true)
        this.configurePiercing(arrow)
        this.casting = false
    }
    configurePiercing(arrow:Arrow){
        arrow.shot='piercing'
        arrow.onHit = (target) => {
            const { value, crit } = this.calculateDamage(this.abilityPower * 2.5)
            target.takeDamage(value, this, "normal", crit, true, this.abilityName)
            arrow.destroy()
        }

    }
}
