import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Vest extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "vest",
        name: "Vest",
        descriptionLines: ["+5% armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-vest", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 5
    }
}
