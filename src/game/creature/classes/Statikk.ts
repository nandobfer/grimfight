import { LightningBolt } from "../../objects/Projectile/Lightningbolt"
import { Game } from "../../scenes/Game"
import { Character } from "../character/Character"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"
import { STATIKK_ATTACK_SHEET, type LegacyAttackSheet } from "../visual/LegacyAttackSheets"

export class Statikk extends Character {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 400,
        baseAttackSpeed: 1.2,
        baseAttackDamage: 20,
        baseMaxMana: 0,
        abilityName: "Guinsoo's Rage",
    }

    manaLocked: boolean = true

    attacksCount = 0

    constructor(scene: Game, id: string) {
        super(scene, "statikk", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Passive: Every [primary.main:3rd attack] launches a chain lightning at the target, dealing [info.main:${Math.round(
            sheet.abilityPower * 1
        )} (75% AP)] damage and propagates 5 times, dealing reduced damage with each propagation`
    }

    /** Legacy visual: two rows of the large `statikk_attacking` sheet (the rig atlas plays `attacking1`/`attacking2`). */
    protected override get legacyAttackSheet(): LegacyAttackSheet {
        return STATIKK_ATTACK_SHEET
    }

    override landAttack(): void {
        super.landAttack()
        this.attacksCount += 1

        if (!this.target || !this?.active) {
            return
        }

        if (this.attacksCount === 3) {
            this.attacksCount = 0

            const lightning = new LightningBolt(this.scene, this.x, this.y, this, this.abilityPower * 1, 5)
            lightning.fire(this.target)
        }
    }

    override refreshStats(): void {
        super.refreshStats()
        this.attacksCount = 0
    }
}
