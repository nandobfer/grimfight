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
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("abilityPower", 30)
        creature.addStatValue("armor", 10)

        const add = () => {
            creature.addStatPercent("abilityPower", 20)
            creature.addStatPercent("armor", 7)
        }


        for(let i=0;i<(this.expedition?.hits??0);i++)add()
        if(this.expedition?.preview)return
        this.modifierScope(creature).on(creature, "kill", ()=>{if(this.expedition)this.expedition.hits++;add()})
    }
}
