import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class InnervatingLocket extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "innervatinglocket",
        name: "Innervating Locket",
        descriptionLines: ["+30% Max health", "+3 mana on hit taken", 'Passive: When cast, heal for 20% health.'],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-innervatinglocket", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatPercent("maxHealth", 30)
        creature.addStatPercent("health", 30)
        creature.addStatValue("manaOnHit", 3)

        if(this.expedition?.preview)return
        const scope = this.modifierScope(creature)

        const onCast = () => {
            creature.heal(creature.maxHealth * 0.2, gearRecovery("innervatinglocket",{ healer: creature, source: this.name }))
        }


        scope.on(creature, "cast", onCast)
    }
}
