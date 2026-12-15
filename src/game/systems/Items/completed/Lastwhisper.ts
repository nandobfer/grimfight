import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Lastwhisper extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "lastwhisper",
        name: "Lastwhisper",
        descriptionLines: ["+15% AS", "+60% critical damage multiplier"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-lastwhisper", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.15
        creature.critDamageMultiplier += 0.6
    }
}
