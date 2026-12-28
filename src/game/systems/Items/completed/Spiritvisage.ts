import { Character } from "../../../creature/character/Character"
import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { gearRecovery } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Spiritvisage extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "spiritvisage",
        name: "Spirit Visage",
        descriptionLines: ["+10% max health", "+5% armor", "+3 mana/s", "Passive: Heals 5% of missing health every second"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-spiritvisage", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.maxHealth += creature.baseMaxHealth * 0.1
        creature.health += creature.baseMaxHealth * 0.1
        creature.armor += 5
        creature.manaPerSecond += 3

        if (this.expedition?.preview) return
        const factor = creature instanceof Character ? 0.05 : 0.03

        const scope = this.modifierScope(creature)

        const regenLife = () => {
            if (this.scene.state !== "fighting") return
            const missingHealthPercent = creature.getMissingHealthFraction()
            const multiplier = 1 - missingHealthPercent
            creature.heal(creature.maxHealth * factor * multiplier, gearRecovery("spiritvisage",{ healer: creature, source: this.name }))
        }

        if (this.expedition) this.periodicRegen(creature, scope, 1000, regenLife)
        else scope.addTimer(this.scene.time.addEvent({ callback: regenLife, loop: true, delay: 1000 }))
    }
}
