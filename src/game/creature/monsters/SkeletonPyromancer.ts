import { attackVariantAt } from "../AttackVariant"
import { ExplosivePumpkinFx } from "../../fx/ExplosivePumpkinFx"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

// Original 256 px frame at double scale, 80% of the half-width.
const PUMPKIN_RADIUS = 204.8

export class SkeletonPyromancer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 400,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.75,
        baseAttackRange: 2,
        abilityName: "Explosive Pumpkin",
    }

    constructor(scene: Game) {
        super(scene, "skeleton_pyromancer")
        this.preferredPosition = "middle"
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new Fireball(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        const { x, y } = this.target.randomPointAround()
        const pumpkin = new ExplosivePumpkinFx(this.scene, x, y, 1)
        pumpkin.onExplode = () => {
            const enemyTeam = this.getEnemyTeam()
            const enemies = enemyTeam.getChildren(true, true)

            for (const enemy of enemies) {
                const distance = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y)
                if (distance <= PUMPKIN_RADIUS) {
                    const damage = this.calculateDamage(this.abilityPower * 2)
                    enemy.takeDamage(damage.value, this, "fire", damage.crit, true, this.abilityName)
                }
            }
        }

        this.casting = false
    }
}
