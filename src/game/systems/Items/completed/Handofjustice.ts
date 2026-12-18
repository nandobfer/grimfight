import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Handofjustice extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "handofjustice",
        name: "Hand of Justice",
        descriptionLines: ["+15% AD", "+15% AP", "+20% critical chance", "+10% life steal"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-handofjustice", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.15)
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.15)
        creature.critChance += 20
        creature.lifesteal += 10
    }
}
