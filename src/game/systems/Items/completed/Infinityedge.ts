import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Infinityedge extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "infinityedge",
        name: "Infinity Edge",
        descriptionLines: ["+30% AD", "+25% critical chance", "+35% critical damage multiplier"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-infinityedge", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.3)
        creature.critChance += 25
        creature.critDamageMultiplier += 0.35
    }
}
