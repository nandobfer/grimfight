import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"

export class Tear extends Item {
    key = "tear"
    name = "Tear"
    descriptionLines = ["+2 mana/s"]

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-tear", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.manaPerSecond += 2
    }
}
