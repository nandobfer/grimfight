import { Creature } from "../../../creature/Creature"
import { Game } from "../../../scenes/Game"
import { activate } from "../../Audio/ArtifactAudio"
import { Item } from "../Item"
import type { ItemMetadata } from "../ItemMetadata"

const MANA_PER_SECOND = 5
const INITIAL_REDUCTION = 15
const CAST_REDUCTION = 5
const MINIMUM_MANA = 15

export class Dawncore extends Item {
    override readonly applyAfterOtherItems = true

    static override readonly metadata: ItemMetadata = {
        key: "dawncore",
        name: "Dawncore",
        descriptionLines: [
            `+${MANA_PER_SECOND} mana/s`,
            `Passive: Reduces maximum mana by ${INITIAL_REDUCTION}.`,
            `Passive: Each cast reduces maximum mana by ${CAST_REDUCTION}.`,
            `Neither effect reduces maximum mana below ${MINIMUM_MANA}.`,
        ],
    }

    constructor(scene: Game, _texture?: string, dataOnly = false) {
        super(scene, "item-dawncore", dataOnly)
    }

    override applyModifier(creature: Creature): void {
        creature.addStatValue("manaPerSecond", MANA_PER_SECOND)
        this.reduceMaxMana(creature, INITIAL_REDUCTION+(this.expedition?.hits??0)*CAST_REDUCTION)
        if(this.expedition?.preview)return
        this.modifierScope(creature).on(creature, "cast", () => {
            if(this.expedition)this.expedition.hits++
            const before = creature.maxMana
            this.reduceMaxMana(creature, CAST_REDUCTION)
            if (before > MINIMUM_MANA && creature.maxMana === MINIMUM_MANA) activate(creature,"dawncore")
        })
    }

    private reduceMaxMana(creature: Creature, requestedReduction: number): void {
        const reduction = Math.min(requestedReduction, Math.max(0, creature.maxMana - MINIMUM_MANA))
        if (reduction > 0) creature.addStatValue("maxMana", -reduction)
    }
}
