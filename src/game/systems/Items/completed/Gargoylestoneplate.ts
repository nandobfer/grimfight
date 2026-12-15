import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Gargoylestoneplate extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "gargoylestoneplate",
        name: "Gargoyle Stoneplate",
        descriptionLines: ["+25% armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-gargoylestoneplate", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 25
    }
}
