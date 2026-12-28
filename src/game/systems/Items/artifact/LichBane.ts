import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearHit } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class LichBane extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "lichbane",
        name: "Lich Bane",
        descriptionLines: ["+40% AP", "Passive: When cast, your next basic attack deals an additional 200% AP as damage."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-lichbane", dataOnly)
    }

    arm(creature:Creature){
        const key=this.scopeKey
        if(creature.pendingAttackBonuses.has(key))return
        if(this.expedition)this.expedition.hits=1
        creature.pendingAttackBonuses.set(key,(victim)=>{
            if(this.expedition)this.expedition.hits=0
            const {value,crit}=creature.calculateDamage(creature.abilityPower*2)
            return gearHit(creature,"lichbane",victim,()=>victim.takeDamage(value,creature,'dark',crit,false,this.name))
        })
    }
    override applyModifier(creature: Creature): void {
        creature.addStatPercent("abilityPower", 40)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)
        const key = this.scopeKey

        // Each copy arms its own bonus, keyed by the item: copies never wrap or restore
        // each other's attack, and releasing the scope (reapply, unequip, destroy) disarms it.
        const onCast = () => this.arm(creature)

        if(this.expedition?.hits)onCast()
        scope.on(creature, "cast", onCast)
        scope.on(creature, "sorcerer-recast", onCast)
        if (this.sprite) scope.on(this.sprite, "destroy", () => this.removeFrom(creature))
        scope.add(() => creature.pendingAttackBonuses.delete(key))
    }
}
