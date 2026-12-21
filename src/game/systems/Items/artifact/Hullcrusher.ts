import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Hullcrusher extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "hullcrusher",
        name: "Hullcrusher",
        descriptionLines: ["+30% AD", "+20% Max health", "+10% armor", "Passive: If there is no character adjacent to you, this item grants double bonuses."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-hullcrusher", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        const factor = creature.getAdjacentAllies().length === 0 ? 2 : 1

        creature.addStatPercent("attackDamage", 30 * factor)
        creature.addStatPercent("maxHealth", 20 * factor)
        creature.addStatPercent("health", 20 * factor)
        creature.addStatValue("armor", 10 * factor)
        if(this.expedition&&!this.expedition.preview){
            this.modifierScope(creature).on(creature.scene.events,'preupdate',()=>{
                if(creature.active&&(creature.getAdjacentAllies().length===0)!==(factor===2))creature.emit('isolation-change')
            })
        }
    }
}
