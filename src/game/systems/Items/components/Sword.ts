import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Sword extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "sword",
        name: "Sword",
        descriptionLines: ["+10% AD"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-sword", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.1)
    }
}
