import { MagicShieldFx } from "../../fx/MagicShieldFx"
import { ProtectiveFrostFx } from "../../fx/ProtectiveFrostFx"
import { Lifetime } from "../../tools/Lifetime"
import { Snowball } from "../../objects/Projectile/Snowball"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const protectiveFrostDuration = 1800
const protectiveFrostImpactProgress = 0.5
const protectiveFrostShieldApRatio = 0.45
const protectiveFrostFreezeDuration = 2000

export class Jacrost extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 140,
        baseMaxHealth: 220,
        abilityName: "Geada Protetora",
    }

    /** Strikes Jacrost played (`getAttackingAnimation`); visual only, never reset by stats. */
    private strikesPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "jacrost", id)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.8)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Sends protective frost across the board. Midway through the storm, allies gain a shield for [success.main:${Math.round(
            sheet.abilityPower * protectiveFrostShieldApRatio
        )} (45% AP)] that can critically shield, and enemies are frozen for [info.main:2 seconds].`
    }

    /** Alternate per unit without advancing the gameplay RNG. */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.strikesPlayed++)
    }

    override landAttack(): void {
        if (!this.target || !this.active) return

        new Snowball(this.scene, this.x, this.y, this).fire(this.target)
    }

    override castAbility(): void {
        this.casting = true
        this.moveLocked = true

        this.drawProtectiveFrost(() => this.applyProtectiveFrost())
    }

    private applyProtectiveFrost(): void {
        if (!this.active) return

        for (const ally of this.team.getChildren(true, true)) {
            if (!ally.active) continue

            const { value } = this.calculateDamage(this.abilityPower * protectiveFrostShieldApRatio)
            ally.gainShield(value, { healer: this, source: this.abilityName })
            new MagicShieldFx(this.scene, ally.x, ally.y, 0.3)
        }

        for (const enemy of this.getEnemyTeam().getChildren(true, true)) {
            if (!enemy.active) continue
            new Freeze(enemy, this, protectiveFrostFreezeDuration).start()
        }
    }

    private drawProtectiveFrost(onImpact: () => void): void {
        const cast = new Lifetime()
        const finish = () => cast.dispose()
        const frost = new ProtectiveFrostFx(this.scene, this.depth + 8, finish)
        let impacted = false
        cast.add(() => {
            frost.destroy()
            this.moveLocked = false
            this.casting = false
        })
        cast.once(this.scene.events, "gamestate", finish)
        cast.once(this.scene.events, "shutdown", finish)
        cast.once(this, "died", finish)
        cast.once(this, "frozen", finish)
        cast.once(this, "destroy", finish)
        const tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: protectiveFrostDuration,
            ease: "Sine.easeInOut",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                if (cast.disposed) return
                const progress = activeTween.getValue() as number
                frost.update(progress, protectiveFrostImpactProgress)

                if (!impacted && progress >= protectiveFrostImpactProgress) {
                    impacted = true
                    onImpact()
                }
            },
            onComplete: finish,
            onStop: finish,
        })
        cast.addTween(tween)
    }
}
