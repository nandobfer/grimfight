import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Belt extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "belt",
        name: "Belt",
        descriptionLines: ["+10% max health"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-belt", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += creature.baseMaxHealth * 0.1
    }
}
