import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class TrinityForce extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "trinityforce",
        name: "Trinity's Force",
        descriptionLines: ["+50% AD", "+50% AP", "+50% AS"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-trinityforce", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackDamage", 50)
        creature.addStatPercent("abilityPower", 50)
        creature.addStatPercent("attackSpeed", 50)
    }
}
