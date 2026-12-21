import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Warmog extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "warmog",
        name: "Warlord's Armor",
        descriptionLines: ["+45% max health"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-warmog", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += creature.baseMaxHealth * 0.45
        creature.health += creature.baseMaxHealth * 0.45
    }
}
