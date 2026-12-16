import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Manazane extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "manazane",
        name: "Manazane",
        descriptionLines: ['+30% AD',"+3 mana /attack", "Passive: When casting for the first time, regenerates 200 mana over 5 seconds."],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-manazane", dataOnly)
        this.smallImage()
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("attackDamage", 30)
        creature.addStatValue("manaPerAttack", 3)

        const scope = this.modifierScope(creature)

        const onCast = () => {
            if (!creature.buffs.has(`manazane_${this.id}`)) {
                creature.buffs.add(`manazane_${this.id}`)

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
