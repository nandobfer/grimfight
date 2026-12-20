import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Krakenslayer extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "krakenslayer",
        name: "Krakenslayer",
        descriptionLines: ["+10% AD", "+15% AS", "Passive: Gains 2% AD when attacking"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-krakenslayer", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.1)
        creature.attackSpeed += creature.baseAttackSpeed * 0.15

        const floor = this.expedition,
            bonus = creature.baseAttackDamage * 0.02
        if (floor) creature.addStatValue("attackDamage", floor.hits * bonus)
        if (floor?.preview) return
        const scope = this.modifierScope(creature)

        const onHit = () => {
            if (floor && (!creature.adventureCombat?.fighting || !creature.active || creature.health <= 0)) return
            if (floor) floor.hits++
            creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.02)
        }

        scope.on(creature, "afterAttack", onHit)
    }
}
