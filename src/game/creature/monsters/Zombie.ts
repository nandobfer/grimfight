import { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
import { during } from "../../systems/Audio/CombatAudio"
import type { CreatureProfileOverrides } from "../CreatureProfile"

export class Zombie extends Monster {
    static override readonly profile: CreatureProfileOverrides = {
        baseMaxHealth: 750,
        baseAttackDamage: 30,
        baseAttackSpeed: 0.5,
        baseMaxMana: 130,
    }

    constructor(scene: Game) {
        super(scene, "zombie")
        this.preferredPosition = "front"
    }

    castAbility(): void {
        this.casting = true

        if (this.target) {
            const { value: damage, crit } = this.calculateDamage(this.abilityPower * 1.3)
            const target = this.target
            during(this,{victim:target,specific:"rotBite"},()=>target.takeDamage(damage, this, "poison", crit))
            this.heal(damage * 2)
        }

        this.casting = false
    }
}
