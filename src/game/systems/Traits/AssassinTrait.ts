import { Character } from "../../creature/character/Character"
import { Creature } from "../../creature/Creature"
import { Trait } from "./Trait"

type TraitBoosts = "bonusCritChance" | "bonusCritDamageMultiplier" | "executeDamageMultiplier"

type AssassinStage = Record<TraitBoosts, number> & {
    descriptionParams: string[]
}

const executeHealthThreshold = 0.2

export class AssassinTrait extends Trait {
    name = "Assassin"
    description =
        "Assassins gain {0} critical hit chance, {1} critical damage, and deal {2} extra damage to enemies below 20% health."
    stages: Map<number, AssassinStage> = new Map([
        [2, { bonusCritChance: 20, bonusCritDamageMultiplier: 0.2, executeDamageMultiplier: 0.2, descriptionParams: ["20%", "20%", "20%"] }],
        [4, { bonusCritChance: 40, bonusCritDamageMultiplier: 0.4, executeDamageMultiplier: 0.4, descriptionParams: ["40%", "40%", "40%"] }],
        [6, { bonusCritChance: 60, bonusCritDamageMultiplier: 0.6, executeDamageMultiplier: 0.6, descriptionParams: ["60%", "60%", "60%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)

        const executeWoundedTarget = (target: Creature, damage: number) => {
            if (target.maxHealth <= 0 || target.health / target.maxHealth > executeHealthThreshold) return

            target.takeDamage(damage * values.executeDamageMultiplier, character, "true", false, false, this.name)
        }
        character.critChance += values.bonusCritChance
        character.critDamageMultiplier += values.bonusCritDamageMultiplier

        scope.on(character, "dealt-damage", executeWoundedTarget)
    }
}
