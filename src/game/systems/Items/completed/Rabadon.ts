import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Rabadon extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "rabadon",
        name: "Rabadon's Death Cap",
        descriptionLines: ["+50% AP"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-rabadon", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.abilityPower += creature.baseAbilityPower * 0.5
    }
}
