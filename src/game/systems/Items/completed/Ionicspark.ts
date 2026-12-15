import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Ionicspark extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "ionicspark",
        name: "Ionic Spark",
        descriptionLines: ["+25% AP", "+10% armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-ionicspark", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.abilityPower += creature.baseAbilityPower * 0.25
        creature.armor += 10
    }
}
