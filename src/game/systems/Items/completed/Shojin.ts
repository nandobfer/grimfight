import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Shojin extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "shojin",
        name: "Shojin's Spear",
        descriptionLines: ["+15% AD", "+5 mana /attack"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-shojin", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.15)
        creature.manaPerAttack += 5
    }
}
