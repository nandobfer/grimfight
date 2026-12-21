import { IceShard } from "../../objects/Projectile/IceShard"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Skeleton } from "./Skeleton"
import { prepareStrike } from "../components/PreparedStrike"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class SkeletonCryomancer extends Skeleton {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 375,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.8,
        baseAttackRange: 3,
        abilityName: "Frost Barrage",
    }

    constructor(scene: Game) {
        super(scene, "skeleton_cryomancer")
        this.preferredPosition = "middle"
    }

    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack(target = this.target) {
        if (!target || !this.active) return

        new IceShard(this.scene, this.x, this.y, this).fire(target)
    }

    override castAbility(): void {
        if (!this.target || !this.active) return

        this.casting = true

        const shards = Math.floor(this.abilityPower * 0.1)

        for (let i = 1; i <= shards; i++) {
            const point = this.randomPointAround(false, true)
            const { x, y } = this.control?.clearLine(this, point) === false ? this : point
            const angle = Phaser.Math.Angle.Between(x, y, this.target.x, this.target.y)

            this.prepareShard(x, y, angle, Phaser.Math.FloatBetween(200, 1500))
        }
        this.casting = false
    }

    prepareShard(x: number, y: number, angle: number, delay?: number) {
        const shard = new IceShard(this.scene, x, y, this).setActive(true).setVisible(true).setRotation(angle)
        shard.barrage = true

        shard.onHit = (target) => {
            if (target) {
                const damage = this.calculateDamage(this.abilityPower * 0.1)
                target.takeDamage(damage.value, this, "cold", damage.crit, true, this.abilityName)
            }

            shard.destroy(true)
        }

        if (delay === undefined) return shard.fireAtAngle(angle, x, y)
        if (this.control) shard.releaseAt = this.scene.combatClock.nowMs + delay
        prepareStrike(
            this,
            delay,
            () => {
                shard.releaseAt = undefined
                if (!this.target) {
                    shard.destroy(true)
                    return
                }

                shard.fire(this.target, x, y)
            },
            () => shard.destroy(true),
        )
    }
}
