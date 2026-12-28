import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearHit } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const BRAMBLE_VEST_HEALTH_RATIO = 0.02

export class Bramblevest extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "bramblevest",
        name: "Bramble Vest",
        descriptionLines: [
            "+5% max health",
            "+15 armor",
            `Passive: When hit by a basic attack, deal physical damage equal to ${BRAMBLE_VEST_HEALTH_RATIO * 100}% of the attacker's max health back to them.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bramblevest", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += 0.05 * creature.baseMaxHealth
        creature.health += 0.05 * creature.baseMaxHealth
        creature.armor += 15

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        scope.on(creature, "basic-attack-taken", (_damage: number, attacker: Creature) => {
            if (this.expedition && !creature.control?.clearLine(creature, attacker)) return
            const thornsDamage = attacker.maxHealth * BRAMBLE_VEST_HEALTH_RATIO
            gearHit(creature,"bramblevest",attacker,()=>attacker.takeDamage(thornsDamage, creature, "normal", false, false, this.name))
        })
    }
}
