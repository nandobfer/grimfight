import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"

export class Cloak extends Item {
    key = "cloak"
    name = "Cloak"
    descriptionLines = ["+5% armor"]

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-cloak", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 5
    }
}
