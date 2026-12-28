import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Manazane extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "manazane",
        name: "Manaspire",
        descriptionLines: ['+30% AD',"+3 mana /attack", "Passive: When casting for the first time, regenerates 200 mana over 5 seconds."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-manazane", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackDamage", 30)
        creature.addStatValue("manaPerAttack", 3)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)
        const p=this.expedition
        if(p){
            if(p.elapsed>0)creature.addStatValue('manaPerSecond',40)
            scope.on(creature,'cast',()=>{
                if(p.spent)return
                p.spent=true
                p.elapsed=5000
                activate(creature,"manazane")
                creature.addStatValue('manaPerSecond',40)
            })
            scope.on(creature.scene.events,'preupdate',()=>{
                if(p.elapsed<=0)return
                p.elapsed=Math.max(0,p.elapsed-creature.scene.combatClock.frameDeltaMs)
                if(!p.elapsed)creature.addStatValue('manaPerSecond',-40)
            })
            return
        }

        const onCast = () => {
            if (!creature.buffs.has(`manazane_${this.id}`)) {
                creature.buffs.add(`manazane_${this.id}`)
                activate(creature,"manazane")

                creature.addStatValue("manaPerSecond", 40) // 200 mana over 5 seconds
                scope.addTimer(
                    creature.scene.time.addEvent({
                        delay: 5000,
                        callback: () => {
                            creature.addStatValue("manaPerSecond", -40)
                        },
                    })
                )
            }
        }


        scope.on(creature, "cast", onCast)
    }

    override cleanup(creature: Creature): void {
        creature.buffs.delete(`manazane_${this.id}`)
    }
}
