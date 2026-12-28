import { beginFire } from "../../systems/Audio/FireAbilityAudio"
import { during } from "../../systems/Audio/CombatAudio"
import { canReach } from "../../systems/Adventure/Heroes/AdventureRangedGeometry"
import { Fireball } from "../../objects/Projectile/Fireball"
import { Game } from "../../scenes/Game"
import { FireRayFx } from "../../fx/FireRayFx"
import { Lifetime } from "../../tools/Lifetime"
import { RNG } from "../../tools/RNG"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import { calculateYueFireRayDamage, YUE_FIRE_RAY_DURATION_MS } from "./YueFireRay"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Yue extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 5,
        baseManaPerSecond: 10,
        baseMaxMana: 30,
        baseMaxHealth: 200,
        abilityName: "Fire Ray",
    }

    /** Attacks Yue played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "yue", id)
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Draws a fire ray to a random enemy over [warning.main:${YUE_FIRE_RAY_DURATION_MS}ms], then deals [info.main:${Math.round(
            calculateYueFireRayDamage(sheet.abilityPower),
        )} (125% AP)] fire damage.`
    }

    override landAttack() {
        if (!this.target || !this.active) return

        const fireball = new Fireball(this.scene, this.x, this.y, this)
        fireball.fire(this.target)
    }

    override castAbility(multiplier = 1): void {
        const target = this.pickFireRayTarget()
        if (!target) {
            this.target = undefined
            return
        }

        this.continueRay(target, multiplier, YUE_FIRE_RAY_DURATION_MS,false)
    }
    rayState?: { target: Creature; multiplier: number; until: number }
    continueRay(target: Creature, multiplier: number, duration: number,resumed=true) {
        if (this.control) this.rayState = { target, multiplier, until: this.scene.combatClock.nowMs + duration }
        this.casting = true
        this.target = target
        this.updateFacingDirection()

        this.drawFireRay(target, duration, resumed, () => {
            if (!target.active || !this.active || !canReach(this, target)) return

            const { value, crit } = this.calculateDamage(calculateYueFireRayDamage(this.abilityPower, multiplier))
            during(this,{victim:target,specific:"fireRayHit"},() =>
                target.takeDamage(value, this, "fire", crit, true, this.abilityName))
        })
    }

    private pickFireRayTarget(): Creature | undefined {
        const enemies = this.getEnemyTeam()
            .getChildren(true, true)
            .filter((enemy) => enemy.active && enemy.canBeTargeted && canReach(this, enemy))

        return enemies.length > 0 ? RNG.pick(enemies) : undefined
    }

    private drawFireRay(target: Creature, duration: number, resumed:boolean, onComplete: () => void) {
        const scene = this.scene
        const cast = new Lifetime().bindTo(scene.events, ["gamestate", "shutdown", "destroy"])
        cast.add(scene.onRoundDispose(() => cast.dispose()))
        const ray = new FireRayFx(scene, this.depth + 6, this, target, () => cast.dispose())
        const discard = () => ray.destroy()
        cast.add(discard)
        cast.add(() => {
            this.casting = false
            this.rayState = undefined
        })
        const stopAudio=beginFire(this,"fireRayFlow",target,duration,resumed)
        cast.add(stopAudio)
        const interrupt = () => { stopAudio(); ray.interrupt() }
        cast.bindTo(this, ["frozen"])
        for (const unit of [this, target]) {
            cast.on(unit, "died", interrupt)
            cast.on(unit, "destroy", interrupt)
        }
        const cancel = () => {
            tween.stop()
            tween.remove()
        }
        const tween = scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration,
            ease: "Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cast.disposed) return
                if (!this.active || !target.active) return interrupt()
                if (!canReach(this, target)) return cast.dispose()
                const progress = 1 - ((1 - activeTween.progress) * duration) / YUE_FIRE_RAY_DURATION_MS
                if (duration === YUE_FIRE_RAY_DURATION_MS) ray.sample(this, target, activeTween.getValue() as number, activeTween.progress)
                else ray.sample(this, target, (1 - Math.cos(progress * Math.PI)) / 2, progress)
            },
            onComplete: () => {
                if (cast.disposed) return
                cast.release(cancel)
                stopAudio(this.active && target.active && canReach(this,target))
                if (this.active && target.active && canReach(this, target)) {
                    // A lethal hit can synchronously emit both died and idle.
                    cast.release(discard)
                    ray.discharge(this, target)
                }
                try {
                    onComplete()
                } finally {
                    cast.dispose()
                }
            },
            onStop: () => cast.release(cancel).dispose(),
        })

        cast.add(cancel)
    }
}
