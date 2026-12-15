import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"

export class Rod extends Item {
    key = "rod"
    name = "Rod"
    descriptionLines = ["+10% AP"]

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-rod", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.abilityPower += creature.baseAbilityPower * 0.1
    }
}
