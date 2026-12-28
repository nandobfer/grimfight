import { Creature } from "../../../creature/Creature"
import type { DamageHit } from "../../../creature/components/CreatureDamage"
import { Game } from "../../../scenes/Game"
import { isAtOrBelowHealthRatio } from "../HealthThresholdTrigger"
import { gearHit } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const ATTACK_DAMAGE = 30
const CRIT_CHANCE = 30
const CRIT_DAMAGE_BONUS = 0.3
const EXECUTE_RATIO = 0.1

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
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", ATTACK_DAMAGE)
        creature.addStatValue("critChance", CRIT_CHANCE)
        creature.addStatValue("critDamageMultiplier", CRIT_DAMAGE_BONUS)
        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        scope.on(creature, "dealt-damage", (victim: Creature, _damage: number, _type: string, _source: string, hit?: DamageHit) => {
            if (isAtOrBelowHealthRatio(victim.health, victim.maxHealth, EXECUTE_RATIO, hit)) {
                gearHit(creature,"goldcollector",victim,()=>victim.takeDamage(victim.health, creature, "true", false, false, this.name))
            }
        })
    }
}
