import { Character } from "../../creature/character/Character"
import { HolyHeal } from "../../fx/HolyHeal"
import { Trait } from "./Trait"

import { belongsTo } from "./TraitMembership"

type TraitBoosts = "healingFactor" | "manaPerSecond"

export class HolyTrait extends Trait {
    name = "Holy"
    description =
        "Holy characters gain {0} mana per second. Each cast heals the Holy ally with the lowest health percentage for {1} of their missing health."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { healingFactor: 0.1, manaPerSecond: 3, descriptionParams: ["3", "10%"] }],
        [4, { healingFactor: 0.15, manaPerSecond: 5, descriptionParams: ["5", "15%"] }],
        [6, { healingFactor: 0.2, manaPerSecond: 7, descriptionParams: ["7", "20%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        character.addStatValue("manaPerSecond", values.manaPerSecond)

        const scope = this.modifierScope(character)

        const castHandler = () => {
            const holyAllies = character.team.getChildren(true, true).filter((item) =>
                item.health>0 && this.activeComp.has(item.name) && belongsTo(item, this.name, this.comp))
            const target = character.team.getLowestHealth(holyAllies)
            if (target) {
                const missingHealthPercent = target.health / target.maxHealth
                const healAmount = target.maxHealth * values.healingFactor * (1 - missingHealthPercent)
                target.heal(healAmount, { healer: character, source: `Trait: ${this.name}` })
                new HolyHeal(character.scene, target.x, target.y)
            }
        }


        scope.on(character, "cast", castHandler)
    }
}
