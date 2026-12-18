import { Fireball } from "../../objects/Projectile/Fireball"
import { FireEmpowerment } from "../../objects/StatusEffect/FireEmpowerment"
import { Game } from "../../scenes/Game"
import { attackVariantAt } from "../AttackVariant"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const fireEmpowermentDuration = 3000
const fireEmpowermentTargets = 3
const fireEmpowermentAttackSpeedPercent = 0.5
const fireEmpowermentDamageApRatio = 0.2

export class Melisandre extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 120,
        baseMaxHealth: 220,
        abilityName: "Fire Empowerment",
    }

    /** Attacks Melisandre played (`getAttackingAnimation`); visual only, never reset by stats. */
    private attacksPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "melisandre", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Empowers the [info.main:${fireEmpowermentTargets}] allies with the lowest health for [info.main:3 seconds], granting [warning.main:50% attack speed] and causing attacks to deal [error.main:${Math.round(
            sheet.abilityPower * fireEmpowermentDamageApRatio
        )} (20% AP)] bonus fire damage.`
    }

    /**
     * Alternates the two standard attacks (`AttackVariant`) instead of drawing them, with the rig atlas
     * and the legacy SVG alike: the choice is visual, and the gameplay RNG (`Phaser.Math.RND`) also rolls
     * the loot.
     */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }

    override landAttack() {
        if (!this.target || !this.active) return

        new Fireball(this.scene, this.x, this.y, this).fire(this.target)
    }

    override castAbility(): void {
        this.casting = true

        const targets = Phaser.Utils.Array.Shuffle([...this.team.getChildren(true, true)])
            .sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth)
            .slice(0, fireEmpowermentTargets)

        for (const target of targets) {
            FireEmpowerment.apply(
                target,
                this,
                fireEmpowermentDuration,
                fireEmpowermentAttackSpeedPercent,
                fireEmpowermentDamageApRatio
            )
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.gainMana(this.maxMana * 0.5)
    }
}
