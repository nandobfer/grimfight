import { attackVariantAt } from "../AttackVariant"
import { ExplosivePumpkinFx } from "../../fx/ExplosivePumpkinFx"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { Skeleton } from "./Skeleton"
import type { CreatureProfileOverrides } from "../CreatureProfile"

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

    // The base constructor extracts the LPC row before subclass fields initialize.
    private declare usesLegacyAttack?: boolean
    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return this.usesLegacyAttack === true ? "attacking" : attackVariantAt(this.attacksPlayed++)
    }

    override extractAttackingAnimation() {
        this.usesLegacyAttack = true
        this.extractSkeletonSpellcast()
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new Fireball(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        const randomPositionAroundTarget = this.target.randomPointAround()

        const pumpkin = new ExplosivePumpkinFx(this.scene, randomPositionAroundTarget.x, randomPositionAroundTarget.y, 1)
        pumpkin.onExplode = () => {
            const enemyTeam = this.getEnemyTeam()
            const enemies = enemyTeam.getChildren(true, true)

            const explosionRadius = (pumpkin.displayWidth / 2) * 0.8

            for (const enemy of enemies) {
                const distance = Phaser.Math.Distance.Between(pumpkin.x, pumpkin.y, enemy.x, enemy.y)
                if (distance <= explosionRadius) {
                    // inside the explosion radius

                    const damage = this.calculateDamage(this.abilityPower * 2)
                    enemy.takeDamage(damage.value, this, "fire", damage.crit, true, this.abilityName)
                }
            }
        }

        this.casting = false
    }
}
