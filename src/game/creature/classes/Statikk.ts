import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import { ChainLightning } from "../../systems/ChainLightning/ChainLightning"
import { Game } from "../../scenes/Game"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

const statikkChain = { limit: 5, ratio: 0.5 }

export class Statikk extends AlternatingAttackCharacter {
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
        return `Passive: Every [primary.main:3rd attack] chains lightning through up to ${statikkChain.limit} enemies, dealing [info.main:${Math.round(
            sheet.abilityPower
        )} (100% AP)] damage to the first and less with each jump.`
    }

    override landAttack(): void {
        const primary = this.target
        const origin = primary && this.attacksCount >= 2 ? { x: primary.x, y: primary.y } : undefined
        super.landAttack()
        this.attacksCount += 1
        if (!primary || !this.active || this.attacksCount < 3) return
        this.attacksCount = 0
        ChainLightning.strike(this, primary, { ...statikkChain, source: this.abilityName, damage: this.abilityPower }, origin)
    }

    override refreshStats(): void {
        super.refreshStats()
        this.attacksCount = 0
    }
}
