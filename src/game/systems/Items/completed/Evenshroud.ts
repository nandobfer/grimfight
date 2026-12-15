import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Evenshroud extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "evenshroud",
        name: "Evenshroud",
        descriptionLines: ["+15% max health", "+10% armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-evenshroud", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += creature.baseMaxHealth * 0.15
        creature.health += creature.baseMaxHealth * 0.15
        creature.armor += 10
    }
}
