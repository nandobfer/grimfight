import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const AP_PERCENT = 30

export class FlickerBlade extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "flickerblade",
        name: "Flicker Blade",
        descriptionLines: ["+30% AD", `+${AP_PERCENT}% AP`, "+40% AS", "Passive: Gain 1% AS, 1% AD and 1% AP when attacking."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-flickerblade", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackDamage", 30)
        if (this.expedition) creature.attributes.addEquipmentPowerPercent(AP_PERCENT)
        else creature.addStatPercent("abilityPower", AP_PERCENT)
        creature.addStatPercent("attackSpeed", 40)

        if (this.expedition?.preview) return
        this.modifierScope(creature).on(creature, "afterAttack", () => {
            if (this.expedition) this.expedition.hits++
            this.addStack(creature)
        })
    }

    override restoreEquipmentStacks(creature: Creature) {
        const hits = this.expedition?.hits ?? 0
        for (let i = 0; i < hits; i++) this.addStack(creature)
    }

    private addStack(creature: Creature) {
        creature.addStatPercent("attackSpeed", 1)
        if (this.expedition) creature.attributes.addEquipmentStack(1)
        else {
            creature.addStatPercent("attackDamage", 1)
            creature.addStatPercent("abilityPower", 1)
        }
        if (creature.bonusAttackSpeed) creature.bonusAttackSpeed += creature.baseAttackSpeed * 0.01
    }
}
