import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class WitsEnd extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "witsend",
        name: "Wit's End",
        descriptionLines: ["+30% AS", "+30% AP", "Passive: Deals 20% of AP when attacking and heals for the same amount."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-witsend", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackSpeed", 30)
        creature.addStatPercent("abilityPower", 30)

        const previousHandler = creature.eventHandlers[`witsend_${this.id}`]
        if (previousHandler) {
            creature.off("afterAttack", previousHandler)
        }

        const afterAttack = (victim: Creature) => {
            const { value, crit } = creature.calculateDamage(creature.abilityPower * 0.2)
            victim.takeDamage(value, creature, "dark", crit, false, this.name)
            creature.heal(value, { healer: creature, source: this.name })
        }

        creature.eventHandlers[`witsend_${this.id}`] = afterAttack

        creature.on("afterAttack", afterAttack)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`witsend_${this.id}`]
        if (handler) {
            creature.off("afterAttack", handler)
            delete creature.eventHandlers[`witsend_${this.id}`]
        }
    }
}
