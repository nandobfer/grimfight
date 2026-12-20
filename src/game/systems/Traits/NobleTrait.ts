import { Character } from "../../creature/character/Character"
import { RNG } from "../../tools/RNG"
import { Trait } from "./Trait"

type TraitBoosts = "goldDropChance"

export class NobleTrait extends Trait {
    reward = (character: Character) => character.level
    name = "Noble"
    description = "When defeating an enemy, Nobles have a {0} chance to drop gold equivalent to their level."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { goldDropChance: 15, descriptionParams: ["15%"] }],
        [4, { goldDropChance: 40, descriptionParams: ["40%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)

        const killHandler = () => {
            const random = RNG.chance()
            if (random <= values.goldDropChance && character?.scene) {
                character.scene.addPlayerGold(this.reward(character))
            }
        }


        scope.on(character, "kill", killHandler)
    }
}
