import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const ARMOR = 5
const ATTACK_SPEED = 0.1
const PENETRATION = 0.3

export class Giantslayer extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "giantslayer",
        name: "Giantslayer",
        descriptionLines: [
            `+${ARMOR} ARM`,
            `+${ATTACK_SPEED * 100}% AS`,
            `Passive: Penetrates ${PENETRATION * 100}% of the target's armor.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-giantslayer", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += ARMOR
        creature.attackSpeed += creature.baseAttackSpeed * ATTACK_SPEED
        creature.armorPenetration = Math.max(creature.armorPenetration, PENETRATION)
    }
}
