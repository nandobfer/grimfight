import { Character } from "../../creature/character/Character"
import { Trait } from "./Trait"

type TraitBoosts = "healthMultiplier" | "apMultiplier"

export class DruidTrait extends Trait {
    name = "Druid"
    description = "Druids receive {0} maximum health and {1} AP for each druid on the field."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([[1, { healthMultiplier: 0.1, apMultiplier: 0.1, descriptionParams: ["10%", "10%"] }]])

    druidsCount = 0

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        character.maxHealth += character.baseMaxHealth * values.healthMultiplier * this.druidsCount
        character.health += character.baseMaxHealth * values.healthMultiplier * this.druidsCount
        const bonus = values.apMultiplier * this.druidsCount
        if (character.name === "bolor") character.attributes.druidBonus = bonus
        else character.addStatPercent("abilityPower", bonus * 100)
    }

    override cleanup(character: Character) {
        if (character.name === "bolor") character.attributes.druidBonus = 0
    }

    override startApplying(characters: Character[]): void {
        super.startApplying(characters)

        this.druidsCount = characters.filter(character => this.wasMember(character)).length
    }
}
