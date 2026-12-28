import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Steadfastheart extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "steadfastheart",
        name: "Steadfast Heart",
        descriptionLines: [
            "+10% armor",
            "+15% critical chance",
            "Passive: When receiving damage, has a chance equivalent to critical hit chance to receive a shield equal to half the damage taken.",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-steadfastheart", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.armor += 10
        creature.critChance += 15

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const critGuard = (damage: number) => {
            const crit = creature.tryCrit()
            if (crit) {
                creature.gainShield(damage * 0.5, gearRecovery("steadfastheart",{ healer: creature, source: this.name }))
            }
        }

        scope.on(creature, "damage-taken", critGuard)
    }
}
