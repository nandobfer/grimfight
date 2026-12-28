import type { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { applyThresholdUntargetable, cleanupThresholdUntargetable } from "../../Combat/ThresholdUntargetable"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

export class Nightedge extends Item {
    static override readonly metadata: ItemMetadata = {
        key: "nightedge",
        name: "Night Edge",
        descriptionLines: ["+15% AD", "+5% armor", "Passive: Upon falling to 60% health for the first time, becomes briefly untargetable"],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-nightedge", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("attackDamage", creature.baseAttackDamage * 0.15)
        creature.armor += 5

        const floor = this.expedition
        if (floor?.spent || floor?.preview) return
        applyThresholdUntargetable(creature, {
            onSpend: () => {
                if (floor) floor.spent = true
                activate(creature,"nightedge")
            },
            key: this.thresholdKey,
            threshold: 0.6,
            duration: 3000,
            source: this.name,
        })
    }

    override cleanup(creature: Creature): void {
        cleanupThresholdUntargetable(creature, this.thresholdKey)
    }

    private get thresholdKey() {
        return `nightedge_${this.id}`
    }
}
