import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Jeweledgauntlet extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "jeweledgauntlet",
        name: "Jeweled Gauntlet",
        descriptionLines: ["+30% AP", "+25% critical chance", "+35% critical damage multiplier"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-jeweledgauntlet", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.3)
        creature.critChance += 25
        creature.critDamageMultiplier += 0.35
    }
}
