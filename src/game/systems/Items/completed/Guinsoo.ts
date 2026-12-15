import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Guinsoo extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "guinsoo",
        name: "Guinsoo's Rage Blade",
        descriptionLines: ["+35% AS", "Passive: Gains 1% AS when attacking"],
    }
    attackSpeedMultiplier = 0.01

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-guinsoo", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackSpeed", 35)

        const previousHandler = creature.eventHandlers[`guinsoo_${this.id}`]
        if (previousHandler) {
            creature.off("afterAttack", previousHandler)
        }

        const onHit = (victim: Creature) => {
            creature.addStatPercent("attackSpeed", 1)

            if (creature.bonusAttackSpeed) creature.bonusAttackSpeed += creature.baseAttackSpeed * 0.01
        }

        creature.eventHandlers[`guinsoo_${this.id}`] = onHit

        creature.on("afterAttack", onHit)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`guinsoo_${this.id}`]
        if (handler) {
            creature.off("afterAttack", handler)
            delete creature.eventHandlers[`guinsoo_${this.id}`]
        }
    }
}
