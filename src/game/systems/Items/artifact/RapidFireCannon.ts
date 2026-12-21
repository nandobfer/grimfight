import { Creature } from "../../../creature/Creature"
import {training} from '../../Adventure/AdventureTypes'
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class RapidFireCannon extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "rapidfirecannon",
        name: "Rapid Fire Cannon",
        descriptionLines: ["+50% AS", "Passive: Infinite attack range."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-rapidfirecannon", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackSpeed", 50)
        creature.attackRange = this.expedition?training.sight/64:Infinity
    }
}
