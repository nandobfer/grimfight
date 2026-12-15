import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Tear extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "tear",
        name: "Tear",
        descriptionLines: ["+2 mana/s"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-tear", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.manaPerSecond += 2
    }
}
