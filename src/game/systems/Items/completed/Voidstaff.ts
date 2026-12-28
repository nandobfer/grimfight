import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Voidstaff extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "voidstaff",
        name: "Void Staff",
        descriptionLines: ["+10% AS", "+3 mana/s", "Passive: Drains 2 mana from the enemy when attacking."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-voidstaff", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.1
        creature.manaPerSecond += 3

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const drainMana = (victim: Creature) => {
            const manaToDrain = 2
            const before = victim.mana
            const own = creature.mana
            victim.gainMana(-manaToDrain)
            creature.gainMana(manaToDrain)
            if (victim.mana < before || creature.mana > own) activate(creature,"voidstaff",victim)
        }

        scope.on(creature, "afterAttack", drainMana)
    }
}
