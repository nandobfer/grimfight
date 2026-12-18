import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export const DEATHBLADE_BASE_AD_PERCENT = 50
export const DEATHBLADE_TOTAL_AD_PERCENT = 30

export class Deathblade extends Item {
    override readonly amplifiesAttackDamage = true
    static override readonly metadata: ItemMetadata = {
        key: "deathblade",
        name: "Death Blade",
        descriptionLines: [
            `+${DEATHBLADE_BASE_AD_PERCENT}% base AD`,
            `Increases total AD by ${DEATHBLADE_TOTAL_AD_PERCENT}%, including all bonus AD.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-deathblade", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attributes.damage.set(this, {
            flat: (creature.baseAttackDamage * DEATHBLADE_BASE_AD_PERCENT) / 100,
            percent: DEATHBLADE_TOTAL_AD_PERCENT,
        })
    }

    override cleanup(creature: Creature): void {
        creature.attributes.damage.set(this, undefined)
    }
}
