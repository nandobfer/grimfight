import type { Character } from "../../creature/character/Character"
import type { Creature } from "../../creature/Creature"
import { bindDestroyCleanup } from "../../tools/destroyCleanup"

export class Trait {
    name: string
    description: string

    comp: string[]
    stages: Map<number, Record<string, any>> = new Map()
    activeComp = new Set<string>()
    activeStage = 0
    maxStage = 0

    constructor(comp: string[]) {
        this.comp = comp
    }

    // each augment must override
    setMaxStage() {
        for (const [stage] of this.stages) {
            if (stage > this.maxStage) {
                this.maxStage = stage
            }
        }
    }

    // each augment must override
    applyModifier(character: Character) {}

    startApplying(characters: Character[]) {
        const compCharacters = characters.filter((c) => this.comp.includes(c.name))
        this.activeComp = new Set(compCharacters.map((c) => c.name))

        this.getActiveStage()
    }

    tryApply(character: Character) {
        if (this.comp.includes(character.name)) {
            this.cleanup(character)
            this.applyModifier(character)
        }
    }

    // each augment must override
    afterApplying(characters: Character[]) {}

    // each augment must override
    cleanup(character: Character) {}

    /** Runs `cleanup` when the unit is destroyed; reapplying the trait keeps a single hook. */
    protected cleanupOnDestroy(creature: Creature) {
        bindDestroyCleanup(creature, `trait_${this.name}`, () => this.cleanup(creature as Character))
    }

    getActiveStage() {
        for (const [stage] of this.stages) {
            if (this.activeComp.size >= stage) {
                this.activeStage = stage
            }
        }
    }
}
