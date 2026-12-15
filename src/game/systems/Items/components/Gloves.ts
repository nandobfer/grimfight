import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Gloves extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "gloves",
        name: "Gloves",
        descriptionLines: ["+10% critical chance"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-gloves", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.critChance += 10
    }
}
