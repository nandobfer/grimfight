import { Creature } from "../../../creature/Creature"
import { effectiveArmor } from "../../../creature/components/CreatureDamage"
import { Game } from "../../../scenes/Game"
import { isAtOrBelowHealthRatio } from "../HealthThresholdTrigger"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const ATTACK_DAMAGE = 30
const CRIT_CHANCE = 30
const CRIT_DAMAGE_BONUS = 0.3
const EXECUTE_RATIO = 0.1
// Compare mitigated health ratios to 15 decimal places after armor and shield arithmetic.
// Unmitigated hits retain their full precision, even one representable step above the limit.
const MITIGATED_RATIO_SCALE = 1e15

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

        scope.on(creature, "dealt-damage", (victim: Creature, _damage: number, type: string) => {
            const mitigated = type !== "true" && effectiveArmor(victim.armor, creature.armorPenetration) !== 0
            if (isAtOrBelowHealthRatio(victim.health, victim.maxHealth, EXECUTE_RATIO, mitigated ? MITIGATED_RATIO_SCALE : undefined)) {
                victim.takeDamage(victim.health, creature, "true", false, false, this.name)
            }
        })
    }
}
