import Phaser from "phaser"
import type { Creature } from "../../creature/Creature"
import type { Game } from "../../scenes/Game"
import { configureHolyShield } from "../../fx/HolyCombatGeometry"
import { paladinVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Dot } from "../StatusEffect/Dot"
import { Projectile } from "./Projectile"

export class HolyShield extends Projectile {
    protected override readonly lightUpdateEvent = "postupdate"
    override speed = 350
    bounces = 3
    applyBurn = false
    critGuaranteed = false
    override destroyOnWallHit = true

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, paladinVisuals.flight.textureKey, "holy", { autoPlayVisual: true, flipX: false })
        configureHolyShield(this)
        this.heroShot={launch:"shieldCast",contact:"shieldClang"}
        this.addLightEffect({
            color: 0xfff176, intensity: 3, radius: 50, minRadius: 45, maxRadius: 55,
            minIntensity: 2, maxIntensity: 3, duration: 240,
        })
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const velocity = this.body?.velocity
        if (velocity && (velocity.x || velocity.y)) this.setRotation(Math.atan2(velocity.y, velocity.x))
    }

    override onHit(target: Creature): void {
        const { value, crit } = this.owner.calculateDamage(this.owner.attackDamage * 0.5 + this.owner.abilityPower * 0.5, this.critGuaranteed)
        target.takeDamage(value, this.owner, "holy", crit, true, this.owner.abilityName)

        if (this.applyBurn) this.burn(target)

        this.bounces -= 1

        if (this.bounces > 0) {
            let nextTarget: Creature | undefined = undefined
            let distanceToNextTarget = 0

            const remainingEnemies = this.getRemainingTargets()
            if (!this.active) return

            for (const creature of remainingEnemies) {
                if(this.owner.control && (!creature.canBeTargeted || !this.owner.control.clearLine(this,creature)||this.owner.control.local?.(creature)===false))continue
                if (creature === target || this.alreadyOverlaped.has(creature)) {
                    continue
                }
                const distance = Phaser.Math.Distance.Between(this.x, this.y, creature.x, creature.y)

                if (!nextTarget) {
                    nextTarget = creature
                    distanceToNextTarget = distance
                    continue
                }

                if (distance < distanceToNextTarget) {
                    nextTarget = creature
                    distanceToNextTarget = distance
                }
            }

            if (nextTarget) {
                this.heroShot={launch:"shieldTurn",contact:"shieldClang"}
                this.fire(nextTarget, target.x, target.y)
            }
        } else {
            this.destroy(true)
        }
    }

    getRemainingTargets() {
        const remainingEnemies = this.owner.getEnemyTeam().getChildren(true, true)

        if (remainingEnemies.every((enemy) => this.alreadyOverlaped.has(enemy))) {
            // this.alreadyOverlaped.clear()
            this.destroy()
        }

        return remainingEnemies
    }

    burn(target: Creature) {
        this.scene.audioDirector?.emit("smiteFire",target,this.owner,false,target)
        const duration = 5000
        const tickRate = 1000
        const ticks = duration / tickRate
        new Dot({
            abilityName: `${this.owner.abilityName} (burn)`,
            damageType: "fire",
            duration,
            target,
            tickRate,
            tickDamage: Math.round((this.owner.attackDamage * 0.5) / ticks),
            user: this.owner,
        }).start()
    }
}
