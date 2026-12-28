import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearHit, gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class WitsEnd extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "witsend",
        name: "Wit's End",
        descriptionLines: ["+30% AS", "+30% AP", "Passive: Deals 20% of AP when attacking and heals for the same amount."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-witsend", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackSpeed", 30)
        creature.addStatPercent("abilityPower", 30)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        const afterAttack = (victim: Creature) => {
            const { value, crit } = creature.calculateDamage(creature.abilityPower * 0.2)
            gearHit(creature,"witsend",victim,()=>victim.takeDamage(value, creature, "dark", crit, false, this.name))
            creature.heal(value, gearRecovery("witsend",{ healer: creature, source: this.name }))
        }


        scope.on(creature, "afterAttack", afterAttack)
    }
}
