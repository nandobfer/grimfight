import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const BASE_AP_PERCENT = 50
const TOTAL_AP_PERCENT = 30

export class Rabadon extends Item {
    override readonly amplifiesAbilityPower = true
    static override readonly metadata: ItemMetadata = {
        key: "rabadon",
        name: "Archmage's Death Cap",
        descriptionLines: [
            `+${BASE_AP_PERCENT}% of base AP`,
            `Passive: Increases total AP by ${TOTAL_AP_PERCENT}%, including this item's bonus and combat effects.`,
            "Multiple copies stack additively.",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-rabadon", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        const power = creature.attributes.power
        power.set(this.scopeKey, {
            flat: (creature.baseAbilityPower * BASE_AP_PERCENT) / 100,
            percent: TOTAL_AP_PERCENT,
        })
        if (!this.expedition?.preview) this.modifierScope(creature).add(() => power.set(this.scopeKey, undefined))
    }
}
