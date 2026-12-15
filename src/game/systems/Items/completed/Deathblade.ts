import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"

export class Deathblade extends Item {
    key = "deathblade"
    name = "Death Blade"
    descriptionLines = ["+50% AD"]

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-deathblade", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackDamage += creature.baseAttackDamage * 0.5
    }
}
