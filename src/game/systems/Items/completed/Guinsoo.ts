import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Guinsoo extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "guinsoo",
        name: "Guinsoo's Rage Blade",
        descriptionLines: ["+35% AS", "Passive: Gains 1% AS when attacking"],
    }
    attackSpeedMultiplier = 0.01

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-guinsoo", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackSpeed", 35)

        const scope = this.modifierScope(creature)

        const onHit = (victim: Creature) => {
            creature.addStatPercent("attackSpeed", 1)

            if (creature.bonusAttackSpeed) creature.bonusAttackSpeed += creature.baseAttackSpeed * 0.01
        }


        scope.on(creature, "afterAttack", onHit)
    }
}
