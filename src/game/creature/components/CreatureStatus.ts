import type { Creature } from "../Creature"
import type { StatusEffect } from "../../objects/StatusEffect/StatusEffect"

/**
 * Status effects active on a creature (`statusEffects`) and the ledger of the attributes
 * their conditions hold (`conditions`). Effects add and remove themselves
 * (`StatusEffect.start`/`expire`) and already expire on the creature's `died` and `destroy`
 * events; this controller ends them all at once and advances them every combat frame.
 */
export class CreatureStatus {
    private updating?: StatusEffect
    private frameDelta = 0

    constructor(private readonly owner: Creature) {}

    /**
     * Single path that ends every effect: each one expires (restoring attributes, releasing
     * listeners and FX) before the collections are emptied.
     */
    expireAll() {
        const owner = this.owner
        for (const effect of [...owner.statusEffects]) {
            effect.expire()
        }

        owner.statusEffects.clear()
        owner.conditions.clear()
    }

    /** A clone born inside a pulse misses the group's current update. Discount only
     * layers still ahead of the pulse in the status set's insertion order. */
    remainingAfterTick(effect: StatusEffect): number {
        const remaining = effect.duration - effect.totalTimePassed
        if (this.updating) {
            for (const layer of this.owner.statusEffects) {
                if (layer === effect) break
                if (layer === this.updating) return Math.max(0, remaining - this.frameDelta)
            }
        }
        return remaining
    }

    tick(delta: number) {
        this.frameDelta = delta
        for (const effect of this.owner.statusEffects) {
            this.updating = effect
            effect.update(delta)
        }
        this.updating = undefined
    }
}
