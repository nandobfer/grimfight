import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class SeekersArmGuard extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "seekersarmguard",
        name: "Seeker's Arm Guard",
        descriptionLines: ["+30% AP", "+10% Armor", "Passive: Killing an enemy grants 20% AP and 7% armor."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-seekersarmguard", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("abilityPower", 30)
        creature.addStatValue("armor", 10)

        const scope = this.modifierScope(creature)

        const onKill = (victim: Creature) => {
            creature.addStatPercent("abilityPower", 20)
            creature.addStatPercent("armor", 7)
        }


        scope.on(creature, "kill", onKill)
    }
}
