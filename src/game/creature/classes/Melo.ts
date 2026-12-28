import { collective, healingPlot } from "../../systems/Audio/HeroAbilityAudio"
import { HolyHeal } from "../../fx/HolyHeal"
import { Holybolt } from "../../objects/Projectile/Holybolt"
import { Game } from "../../scenes/Game"
import { AlternatingAttackCharacter } from "../character/AlternatingAttackCharacter"
import type { CreatureProfileOverrides } from "../CreatureProfile"
import type { CharacterSheet } from "../character/CharacterSheet"

export class Melo extends AlternatingAttackCharacter {
    static override readonly profile: CreatureProfileOverrides = {
        baseAttackSpeed: 0.5,
        baseAttackRange: 3,
        baseManaPerSecond: 10,
        baseMaxMana: 120,
        baseMaxHealth: 220,
        abilityName: "Healing Prayer",
    }

    constructor(scene: Game, id: string) {
        super(scene, "melo", id)
    }

    static override describeAbility(sheet: CharacterSheet): string {
        return `Heals the 3 allies with the lowest health for [info.main:${Math.round(sheet.abilityPower * 1)} (100% AP)]`
    }

    override landAttack() {
        if (!this.target || !this?.active) return

        new Holybolt(this.scene, this.x, this.y, this).fire(this.target)
    }

    override castAbility(): void {
        if (!this.target && !this.control) return

        this.casting = true

        try {
            const targets = this.team.getChildren(true,true).filter(a=>!this.control||(a.health<a.maxHealth&&(a===this||this.control.local?.(a)))).sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth).slice(0, 3)

            const healed:typeof targets=[]
            targets.forEach((target) => {
                const { value } = this.calculateDamage(this.abilityPower)
                target.heal(value, healingPlot(this,this.abilityName,u=>healed.push(u)))
                new HolyHeal(this.scene, target.x, target.y, 0.7)
            })
            collective(this,"prayer",healed)
        } catch (error) {
            console.log(error)
        }

        this.casting = false
    }

    override refreshStats(): void {
        super.refreshStats()
        this.mana = this.maxMana * 0.35
    }
}
