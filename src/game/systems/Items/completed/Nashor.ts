import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Nashor extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "nashor",
        name: "Nashor's Tooth",
        descriptionLines: ["+15% AS", "+20% AP", "Passive: Deals 15% of AP when attacking."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-nashor", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.15
        creature.abilityPower += creature.baseAbilityPower * 0.2

        const previousHandler = creature.eventHandlers[`nashor_${this.id}`]
        if (previousHandler) {
            creature.off("afterAttack", previousHandler)
        }

        const afterAttack = (victim: Creature) => {
            const { value, crit } = creature.calculateDamage(creature.abilityPower * 0.15)
            victim.takeDamage(value, creature, "dark", crit, false, this.name)
        }

        creature.eventHandlers[`nashor_${this.id}`] = afterAttack

        creature.on("afterAttack", afterAttack)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`nashor_${this.id}`]
        if (handler) {
            creature.off("afterAttack", handler)
            delete creature.eventHandlers[`nashor_${this.id}`]
        }
    }
}
