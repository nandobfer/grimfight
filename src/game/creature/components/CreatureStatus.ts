import type { Creature } from "../Creature"

/**
 * Status effects active on a creature (`statusEffects`) and the ledger of the attributes
 * their conditions hold (`conditions`). Effects add and remove themselves
 * (`StatusEffect.start`/`expire`) and already expire on the creature's `died` and `destroy`
 * events; this controller ends them all at once and advances them every combat frame.
 */
export class CreatureStatus {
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

    tick(delta: number) {
        for (const effect of this.owner.statusEffects) {
            effect.update(delta)
        }
    }
}
