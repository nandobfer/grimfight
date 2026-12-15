import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class ProwlersClaw extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "prowlersclaw",
        name: "Prowler's Claw",
        descriptionLines: [
            "+30% AD",
            "+35% crit damage multiplier",
            "Passive: After killing an enemy, dashes to the most injured enemy and attack once for 100% AD damage.",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-prowlersclaw", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", 30)
        creature.addStatValue("critDamageMultiplier", 0.35)

        const previousHandler = creature.eventHandlers[`prowlersclaw_${this.id}`]
        if (previousHandler) {
            creature.off("kill", previousHandler)
        }

        const onKill = (victim: Creature) => {
            const position = victim.randomPointAround()
            creature.dashTo(position.x, position.y, () => {
                const damage = creature.calculateDamage(creature.attackDamage)
                creature.target?.takeDamage(damage.value, creature, "normal", damage.crit, true, this.name)
                creature.onHit(creature.target)
            })
        }

        creature.eventHandlers[`prowlersclaw_${this.id}`] = onKill

        creature.on("kill", onKill)
        creature.once("destroy", () => this.cleanup(creature))
    }

    override cleanup(creature: Creature): void {
        const handler = creature.eventHandlers[`prowlersclaw_${this.id}`]
        if (handler) {
            creature.off("kill", handler)
            delete creature.eventHandlers[`prowlersclaw_${this.id}`]
        }
    }
}
