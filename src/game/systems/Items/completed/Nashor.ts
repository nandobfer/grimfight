import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearHit } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Nashor extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "nashor",
        name: "Wyrm's Tooth",
        descriptionLines: ["+15% AS", "+20% AP", "Passive: Deals 15% of AP when attacking."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-nashor", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.attackSpeed += creature.baseAttackSpeed * 0.15
        creature.addStatValue("abilityPower", creature.baseAbilityPower * 0.2)

        if (this.expedition?.preview) return
        const scope = this.modifierScope(creature)

        const afterAttack = (victim: Creature) => {
            const { value, crit } = creature.calculateDamage(creature.abilityPower * 0.15)
            gearHit(creature,"nashor",victim,()=>victim.takeDamage(value, creature, "dark", crit, false, this.name))
        }

        scope.on(creature, "afterAttack", afterAttack)
    }
}
