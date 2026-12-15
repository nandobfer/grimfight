import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Bramblevest extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "bramblevest",
        name: "Bramble Vest",
        descriptionLines: ["+5% max health", "+15% armor", "Passive: When hit, deals damage equals to (10 + floor) to attacker."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bramblevest", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += 0.05 * creature.baseMaxHealth
        creature.health += 0.05 * creature.baseMaxHealth
        creature.armor += 15

        const previousHandler = creature.eventHandlers[`bramblevest_${this.id}`]
        if (previousHandler) {
            creature.off("damage-taken", previousHandler)
        }

        const dealThorns = (damage: number, attacker: Creature) => {
            const thornsDamage = creature.calculateDamage(10 + this.scene.floor)
            attacker.takeDamage(Math.max(thornsDamage.value, attacker.maxHealth * 0.02), creature, "normal", thornsDamage.crit, false, this.name)
        }

        creature.eventHandlers[`bramblevest_${this.id}`] = dealThorns

        creature.on("damage-taken", dealThorns)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`bramblevest_${this.id}`]
        if (handler) {
            creature.off("damage-taken", handler)
            delete creature.eventHandlers[`bramblevest_${this.id}`]
        }
    }
}
