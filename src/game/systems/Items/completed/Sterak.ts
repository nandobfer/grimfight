import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Sterak extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "sterak",
        name: "Sterak's Gauge",
        descriptionLines: [
            "+20% AD",
            "+20% max health",
            "Passive: Upon falling to 50% health for the first time, receives a shield equal to 40% of max health",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-sterak", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackDamage += creature.baseAttackDamage * 0.2
        creature.maxHealth += creature.baseMaxHealth * 0.2
        creature.health += creature.baseMaxHealth * 0.2

        const scope = this.modifierScope(creature)

        const watchLife = (damage: number) => {
            if (creature.health / creature.maxHealth <= 0.5) {
                creature.gainShield(creature.maxHealth * 0.4, { healer: creature, source: this.name })

                creature.off("damage-taken", watchLife)
            }
        }


        scope.on(creature, "damage-taken", watchLife)
    }
}
