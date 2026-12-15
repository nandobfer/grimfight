import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Cloak extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "cloak",
        name: "Cloak",
        descriptionLines: ["+5% armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-cloak", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 5
    }
}
