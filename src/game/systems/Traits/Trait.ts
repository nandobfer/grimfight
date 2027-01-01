import type { Character } from "../../creature/character/Character"
import type { Creature } from "../../creature/Creature"
import type { Lifetime } from "../../tools/Lifetime"
import { belongsTo } from "./TraitMembership"

export class Trait {
    private previousMembers = new WeakSet<Character>()

    wasMember(character: Character) {
        return this.previousMembers.has(character) || this.comp.includes(character.name)
    }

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
    applyModifier(character: Character) { void character }

    startApplying(characters: Character[]) {
        const compCharacters = characters.filter((c) => belongsTo(c, this.name, this.comp))
        this.previousMembers = new WeakSet(compCharacters)
        this.activeComp = new Set(compCharacters.map((c) => c.name))

        this.getActiveStage()
    }

    tryApply(character: Character) {
        if (belongsTo(character.master?.name==="silvano"?character.master:character, this.name, this.comp)) {
            this.previousMembers.add(character)
            this.removeFrom(character)
            this.applyModifier(character)
        }
    }

    /**
     * Key of the trait's resources on a unit. It is the trait name, not the instance:
     * the instance rebuilt by `resetTraits` replaces whatever the previous one left.
     */
    get scopeKey() {
        return `trait:${this.name}`
    }

    /** Fresh resource scope for the unit; call it once at the start of `applyModifier`. */
    protected modifierScope(creature: Creature): Lifetime {
        return creature.resourceScopes.renew(this.scopeKey)
    }

    /** The trait stops acting on the unit: state is reverted and its resources released. */
    removeFrom(character: Character) {
        this.cleanup(character)
        character.resourceScopes.release(this.scopeKey)
    }

    // each augment must override
    afterApplying(characters: Character[]) { void characters }

    /** Reverts trait state kept outside the resource scope. */
    cleanup(_character: Character) {}

    getActiveStage() {
        this.activeStage = 0
        for (const [stage] of this.stages) {
            if (this.activeComp.size >= stage && stage > this.activeStage) {
                this.activeStage = stage
            }
        }
    }
}
