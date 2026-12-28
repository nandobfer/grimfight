import { Character } from "../../../creature/character/Character"
import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Dragonclaw extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "dragonclaw",
        name: "Dragon Claw",
        descriptionLines: ["+5% max health", "+15% armor", "Passive: Heals 5% of max health every 2 seconds"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-dragonclaw", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += creature.baseMaxHealth * 0.05
        creature.health += creature.baseMaxHealth * 0.05
        creature.armor += 15

        if (this.expedition?.preview) return
        const factor = creature instanceof Character ? 0.05 : 0.03

        const scope = this.modifierScope(creature)

        const regenLife = () => {
            if (this.scene.state !== "fighting") return
            creature.heal(creature.maxHealth * factor, gearRecovery("dragonclaw",{ healer: creature, source: this.name }))
        }

        if (this.expedition) this.periodicRegen(creature, scope, 2000, regenLife)
        else scope.addTimer(this.scene.time.addEvent({ callback: regenLife, loop: true, delay: 2000 }))
    }
}
