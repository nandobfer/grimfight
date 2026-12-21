import { AttributeStatus, Creature } from "../../creature/Creature"
import type { Lifetime } from "../../tools/Lifetime"
import { RNG } from "../../tools/RNG"

export interface AuraParams {
    name: string
    stats?: Partial<Record<AttributeStatus, number>>
}

export class Aura {
    name: string
    stats?: Partial<Record<AttributeStatus, number>>
    id = RNG.uuid()

    constructor(params: AuraParams) {
        this.name = params.name
        this.stats = params.stats
    }

    // each aura must override
    applyModifier(creature: Creature) { void creature }

    tryApply(creature: Creature) {
        this.removeFrom(creature)
        this.applyModifier(creature)
    }

    /** Key of the aura's resources on a creature: each aura instance has its own. */
    get scopeKey() {
        return `aura:${this.id}`
    }

    /** Fresh resource scope for the creature; call it once at the start of `applyModifier`. */
    protected modifierScope(creature: Creature): Lifetime {
        return creature.resourceScopes.renew(this.scopeKey)
    }

    /** The aura stops acting on the creature: state is reverted and its resources released. */
    removeFrom(creature: Creature) {
        this.cleanup(creature)
        creature.resourceScopes.release(this.scopeKey)
    }

    // each aura must override
    afterApplying(creatures: Creature[]) { void creatures }

    /** Reverts aura state kept outside the resource scope. */
    cleanup(_creature: Creature) {}
}
