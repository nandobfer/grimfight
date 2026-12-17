import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import { Creature } from "../Creature"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { FRANK_ATTACK_ROW } from "./FrankAttack"
import { attackVariantAt } from "../AttackVariant"

export class Frank extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 1.25,
        baseAttackDamage: 13,
        baseAttackRange: 1,
        baseMaxHealth: 500,
        baseArmor: 10,
        baseMaxMana: 0,
        abilityName: "Life Drain",
    }

    manaLocked: boolean = true
    attacksCount = 0
    /** Strikes Frank played (`getAttackingAnimation`); visual only, never reset by stats. */
    private strikesPlayed = 0

    constructor(scene: Game, id: string) {
        super(scene, "frank", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Every [primary.main:3rd attack] drains [info.main:${Math.round(sheet.abilityPower * 0.4)} (40% AP)] health from the target.`
    }

    /**
     * Legacy LPC sheet only (the rig atlas brings its own two strikes and impact frames): both
     * attacks play the thrust row, so Frank picks `attacking1`/`attacking2` like the others with
     * either visual.
     */
    override extractAttackingAnimation() {
        const row = FRANK_ATTACK_ROW
        for (const key of ["attacking1", "attacking2"] as const) {
            this.extractAnimationsFromSpritesheet(key, row.startingFrame, row.usedFramesPerRow)
            this.setAttackAnimationImpactFrame(key, row.impactFrame)
        }
    }

    /**
     * Alternates the two standard strikes (`AttackVariant`) instead of drawing them: the choice is
     * visual, and the gameplay RNG (`Phaser.Math.RND`) also rolls the loot. Other creatures keep the
     * base choice.
     */
    override getAttackingAnimation(): string {
        return attackVariantAt(this.strikesPlayed++)
    }

    // levelUp(): void {
    //     super.levelUp()

    //     this.baseAttackDamage += 10
    // }

    override landAttack() {
        super.landAttack()
        this.attacksCount += 1

        if (!this.target) {
            return
        }

        if (this.attacksCount === 3) {
            this.attacksCount = 0
            this.drainLife(this.target)
        }
    }

    drainLife(target: Creature) {
        const damage = this.calculateDamage(this.abilityPower * 0.4)
        target.takeDamage(damage.value, this, "poison", damage.crit, true, this.abilityName)
        this.heal(damage.value, { healer: this, source: this.abilityName })
    }

    override refreshStats(): void {
        super.refreshStats()
        this.manaLocked = true
        this.attacksCount = 0
    }
}
