import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { isAtOrBelowHealthRatio } from "../HealthThresholdTrigger"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const ATTACK_DAMAGE = 30
const CRIT_CHANCE = 30
const CRIT_DAMAGE_BONUS = 0.3
const EXECUTE_RATIO = 0.1
// Armor and shield subtraction can leave a one-ulp residue on the normalized health scale.
const EXECUTE_ROUNDOFF = Number.EPSILON

export class GoldCollector extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "goldcollector",
        name: "Gold Collector",
        descriptionLines: [
            `+${ATTACK_DAMAGE} AD`,
            `+${CRIT_CHANCE}% crit chance`,
            `+${CRIT_DAMAGE_BONUS.toFixed(2)}x crit damage multiplier`,
            `Passive: If your damage leaves an enemy at ${EXECUTE_RATIO * 100}% health or less, execute them with true damage.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-goldcollector", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        const scope = this.modifierScope(creature)
        creature.addStatValue("attackDamage", ATTACK_DAMAGE)
        creature.addStatValue("critChance", CRIT_CHANCE)
        creature.addStatValue("critDamageMultiplier", CRIT_DAMAGE_BONUS)

        scope.on(creature, "dealt-damage", (victim: Creature) => {
            if (isAtOrBelowHealthRatio(victim.health, victim.maxHealth, EXECUTE_RATIO, EXECUTE_ROUNDOFF)) {
                victim.takeDamage(victim.health, creature, "true", false, false, this.name)
            }
        })
    }
}
