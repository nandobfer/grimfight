import { Creature } from "../../../creature/Creature"
import { Dot } from "../../../objects/StatusEffect/Dot"
import { Game } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Morello extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "morello",
        name: "Necronomicon",
        descriptionLines: [
            "+10% max health",
            "+20% AP",
            "Passive: When attacking, applies a burn that deals 1% of the enemy's max health per second, lasts 5 seconds.",
        ],
    }
    burns = new WeakMap<Creature, Dot>()

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-morello", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.2)
        creature.maxHealth += creature.baseMaxHealth * 0.1
        creature.health += creature.baseMaxHealth * 0.1

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const applyBurn = (victim: Creature) => {
            const burn = this.burns.get(victim)
            if (!burn) {
                const burn = new Dot({
                    damageType: "fire",
                    duration: 5000,
                    target: victim,
                    tickDamage: victim.maxHealth * 0.01,
                    tickRate: 950,
                    user: creature,
                    abilityName: this.name,
                    emitDamageEvents: false,
                })
                this.burns.set(victim, burn)
                burn.start()
                activate(creature,"morello",victim)
            } else {
                burn.resetDuration()
            }
        }

        scope.on(creature, "dealt-damage", applyBurn)
    }
}
