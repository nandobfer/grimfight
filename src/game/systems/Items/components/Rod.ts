import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Rod extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "rod",
        name: "Rod",
        descriptionLines: ["+10% AP"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-rod", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.1)
    }
}
