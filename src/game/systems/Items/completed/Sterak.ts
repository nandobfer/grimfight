import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { armHealthThresholdTrigger } from "../HealthThresholdTrigger"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

/** Health ratio that triggers the shield, once per combat. */
export const STERAK_THRESHOLD = 0.5
/** Shield granted on trigger, as a ratio of max health. */
export const STERAK_SHIELD_RATIO = 0.4

export class Sterak extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "sterak",
        name: "Last Stand Gauntlet",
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
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.2)
        creature.maxHealth += creature.baseMaxHealth * 0.2
        creature.health += creature.baseMaxHealth * 0.2

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        armHealthThresholdTrigger(
            scope,
            creature,
            STERAK_THRESHOLD,
            () => {
                creature.gainShield(creature.maxHealth * STERAK_SHIELD_RATIO, gearRecovery("sterak",{ healer: creature, source: this.name }))
            },
            this.battleCharge(creature),
        )
    }
}
