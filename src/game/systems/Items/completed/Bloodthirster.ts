import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { armHealthThresholdTrigger } from "../HealthThresholdTrigger"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

/** Health ratio that triggers the shield, once per combat. */
export const BLOODTHIRSTER_THRESHOLD = 0.4
/** Shield granted on trigger, as a ratio of max health. */
export const BLOODTHIRSTER_SHIELD_RATIO = 0.25

export class Bloodthirster extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "bloodthirster",
        name: "Bloodthirster",
        descriptionLines: [
            "+20% AD",
            "+5% armor",
            "+20% life steal",
            "Passive: Upon falling to 40% health for the first time, receives a shield for 25% of max health",
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-bloodthirster", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", 0.2 * creature.baseAttackDamage)
        creature.armor += 5
        creature.lifesteal += 20

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        armHealthThresholdTrigger(
            scope,
            creature,
            BLOODTHIRSTER_THRESHOLD,
            () => {
                creature.gainShield(creature.maxHealth * BLOODTHIRSTER_SHIELD_RATIO, gearRecovery("bloodthirster",{ healer: creature, source: this.name }))
            },
            this.battleCharge(creature),
        )
    }
}
