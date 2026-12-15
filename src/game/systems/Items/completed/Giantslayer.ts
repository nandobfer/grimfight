import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Giantslayer extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "giantslayer",
        name: "Giantslayer",
        descriptionLines: ["+20 AD", "+20 AS"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-giantslayer", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackDamage += creature.baseAttackDamage * 0.2
        creature.attackSpeed += creature.baseAttackSpeed * 0.2
    }
}
