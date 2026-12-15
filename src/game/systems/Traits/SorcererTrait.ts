import { Character } from "../../creature/character/Character"
import { Trait } from "./Trait"

type TraitBoosts = "apMultiplier"

export class SorcererTrait extends Trait {
    name = "Sorcerer"
    description = "When casting a spell, Sorcerers cast an additional spell, with {0} effectiveness."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { apMultiplier: 0.5, descriptionParams: ["50%"] }],
        [4, { apMultiplier: 0.75, descriptionParams: ["75%"] }],
        [6, { apMultiplier: 1.25, descriptionParams: ["125%"] }],
        [8, { apMultiplier: 2.00, descriptionParams: ["200%"] }],
    ])

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)

        const castHandler = () => {
            character.scene?.time.delayedCall(500, () => {
                character.castAbility(values.apMultiplier)
            })
        }


        scope.on(character, "cast", castHandler)
    }
}
