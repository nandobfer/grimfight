import type { Aura } from "../../systems/Aura/Aura"
import { computeCreatureSpeeds, computeCreatureStats } from "../CreatureProfile"
import type { AttributeStatus, Creature } from "../Creature"

/**
 * Round attributes of a creature: the stats derived from its base profile, the single
 * refresh pass that rebuilds them with every modifier layer (items, traits, augments,
 * auras), and the aura and augment layers themselves. The pass flag (`isRefreshing`) and
 * the aura set (`auras`) stay on the creature, where items and traits read them.
 */
export class CreatureAttributes {
    constructor(private readonly owner: Creature) {}

    /** Runs one refresh pass. A refresh requested while another one runs is ignored. */
    refresh(pass: () => void) {
        const owner = this.owner
        if (owner.isRefreshing) return
        owner.isRefreshing = true
        try {
            pass()
            // Restore delayed bonuses only after all layers have seen their normal inputs.
            owner.emit("stats-rebuilt")
        } finally {
            owner.isRefreshing = false
        }
    }

    calculateStats() {
        Object.assign(this.owner, computeCreatureStats(this.owner))
        this.owner.armorPenetration = 0
    }

    calculateSpeeds() {
        Object.assign(this.owner, computeCreatureSpeeds(this.owner))
    }

    addPercent(stat: AttributeStatus, percent: number) {
        const baseValue = this.owner[stat]
        this.owner[stat] += (baseValue * percent) / 100
    }

    addValue(stat: AttributeStatus, value: number) {
        this.owner[stat] += value
    }

    levelMultiplier(min: number, base: number) {
        return Math.max(min, Math.pow(base, this.owner.level - 1))
    }

    /** Auras of the creature itself, of its team and of its master's team. */
    applyAuras() {
        const owner = this.owner
        owner.auras?.forEach((aura) => aura.tryApply(owner))
        owner.team?.auras?.forEach((aura) => aura.tryApply(owner))
        owner.master?.team.auras?.forEach((aura) => aura.tryApply(owner))
    }

    /** Augments of the creature's team, or of its master's team for a minion. */
    applyAugments() {
        const owner = this.owner
        const team = owner.master?.team || owner.team
        team?.augments?.forEach((augment) => augment.applyModifier(owner))
    }

    addAura(aura: Aura) {
        this.owner.auras.add(aura)
        aura.tryApply(this.owner)
    }

    removeAura(aura: Aura) {
        aura.removeFrom(this.owner)
        this.owner.auras.delete(aura)
    }

    /** Undoes every aura still applied when the creature goes away. */
    releaseAuras() {
        this.owner.auras?.forEach((aura) => aura.removeFrom(this.owner))
    }
}
