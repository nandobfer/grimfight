import { Character } from "./Character"
import { attackVariantAt } from "../AttackVariant"

/** Two strikes in order, independent of the run's random stream. */
export abstract class AlternatingAttackCharacter extends Character {
    private attacksPlayed = 0

    override getAttackingAnimation(): string {
        return attackVariantAt(this.attacksPlayed++)
    }
}
