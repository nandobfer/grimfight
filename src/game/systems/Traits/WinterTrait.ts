import { Stun } from "../../objects/StatusEffect/Stun"
import { Character } from "../../creature/character/Character"
import { Creature } from "../../creature/Creature"
import { Freeze } from "../../objects/StatusEffect/Freeze"
import { RNG } from "../../tools/RNG"
import { Trait } from "./Trait"

type TraitBoosts = "freezeChance" | "critChanceBonus"

export class WinterTrait extends Trait {
    name = "Winter"
    description =
        "Winter characters have a {0} chance to freeze the enemy for 1 second when attacking. Additionally, their attacks have {1} more chance to critically hit frozen targets."
    stages: Map<number, Record<TraitBoosts, any>> = new Map([
        [2, { freezeChance: 5, critChanceBonus: 20, descriptionParams: ["5%", "20%"] }],
        [4, { freezeChance: 10, critChanceBonus: 40, descriptionParams: ["10%", "40%"] }],
        [6, { freezeChance: 15, critChanceBonus: 60, descriptionParams: ["15%", "60%"] }],
    ])

    originalTryCrits = new WeakMap<Character, Character["tryCrit"]>()

    constructor(comp: string[]) {
        super(comp)
        this.setMaxStage()
    }

    override applyModifier(character: Character): void {
        const values = this.stages.get(this.activeStage)
        if (!values) return

        const scope = this.modifierScope(character)

        const onAttack = (target: Creature) => {
            if (RNG.chance() <= values.freezeChance) {
                new Freeze(target, character, 1000).start()
            }
        }


        scope.on(character, "dealt-damage", onAttack)

        this.resetCharacterTryCrit(character)
        // Keep the function itself (not a bound copy): restoring it must give back exactly
        // what was there, or every reapplication would wrap one more layer around it.
        const originalTryCrit = character.tryCrit
        this.originalTryCrits.set(character, originalTryCrit)

        character.tryCrit = (bonus = 0, victim = character.target) => {
            let critChanceBonus = bonus
            if (victim?.frozen && !Stun.withoutIce(victim)) {
                critChanceBonus += values.critChanceBonus
            }
            return originalTryCrit.call(character, critChanceBonus, victim)
        }
    }

    override cleanup(character: Character) {
        this.resetCharacterTryCrit(character)
    }

    resetCharacterTryCrit(character: Character) {
        const originalTryCrit = this.originalTryCrits.get(character)
        if (originalTryCrit) {
            character.tryCrit = originalTryCrit
            this.originalTryCrits.delete(character)
        }
    }
}
