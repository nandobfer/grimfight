import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Bow extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "bow",
        name: "Bow",
        descriptionLines: ["+10% AS"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bow", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.1
    }
}
