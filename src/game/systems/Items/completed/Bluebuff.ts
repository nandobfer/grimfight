import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Bluebuff extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "bluebuff",
        name: "Azure Brand",
        descriptionLines: ["+5 mana/s", "Passive: Maximum mana reduced by 15"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bluebuff", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.manaPerSecond += 5
        creature.maxMana -= 15
    }
}
