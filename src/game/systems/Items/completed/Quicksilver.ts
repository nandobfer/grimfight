import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Quicksilver extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "quicksilver",
        name: "Quicksilver Band",
        descriptionLines: ["+10% armor", "+15% critical chance", "Passive: Gains hit critical chance equivalent to your armor"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-quicksilver", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 10
        creature.critChance += 15

        creature.critChance += creature.armor
        if (this.expedition && !this.expedition.preview) {
            this.modifierScope(creature).on(creature, 'adventure-armor-gain', (gain: number) => {
                creature.critChance += gain
                creature.emit('adventure-crit-gain', gain)
            })
        }
    }
}
