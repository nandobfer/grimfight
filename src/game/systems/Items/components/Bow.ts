import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"

export class Bow extends Item {
    key = "bow"
    name = "Bow"
    descriptionLines = ["+10% AS"]

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bow", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.1
    }
}
