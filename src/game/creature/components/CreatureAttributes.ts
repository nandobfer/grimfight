import type { Aura } from "../../systems/Aura/Aura"
import { computeCreatureSpeeds, computeCreatureStats } from "../CreatureProfile"
import type { AttributeStatus, Creature } from "../Creature"
import { CreatureAttackDamage } from "./CreatureAttackDamage"

/**
 * Round attributes of a creature: the stats derived from its base profile, the single
 * refresh pass that rebuilds them with every modifier layer (items, traits, augments,
 * auras), and the aura and augment layers themselves. The pass flag (`isRefreshing`) and
 * the aura set (`auras`) stay on the creature, where items and traits read them.
 */
export class CreatureAttributes {
    readonly damage = new CreatureAttackDamage()
    private relativeDamage?: { percent: number; onApplied?: (bonus: number) => void }[]

    constructor(private readonly owner: Creature) {}

    /** Runs one refresh pass. A refresh requested while another one runs is ignored. */
    refresh(pass: () => void) {
        const owner = this.owner
        if (owner.isRefreshing) return
        owner.isRefreshing = true
        try {
            pass()
        } finally {
            owner.isRefreshing = false
        }
        // Restore combat bonuses only after a successful, complete rebuild.
        owner.emit("stats-rebuilt")
    }

    calculateStats() {
        const { attackDamage, ...stats } = computeCreatureStats(this.owner)
        this.damage.reset(attackDamage)
        Object.assign(this.owner, stats)
        this.owner.armorPenetration = 0
    }

    calculateSpeeds() {
        Object.assign(this.owner, computeCreatureSpeeds(this.owner))
    }

    /** With a final amplifier, all flat equipment AD must precede relative AD bonuses.
     * Leave the order of other stats, hooks and listener registration untouched. */
    withFlatDamageFirst(apply: () => void) {
        const pending: NonNullable<typeof this.relativeDamage> = []
        this.relativeDamage = pending
        try {
            apply()
        } finally {
            this.relativeDamage = undefined
        }
        // Snapshot the Talisman's contribution on top of the other equipment percentages.
        for (const { percent, onApplied } of pending) if (!onApplied) this.addDamagePercent(percent)
        for (const { percent, onApplied } of pending) if (onApplied) this.addDamagePercent(percent, onApplied)
    }

    addDamagePercent(percent: number, onApplied?: (bonus: number) => void) {
        if (this.relativeDamage) {
            this.relativeDamage.push({ percent, onApplied })
            return
        }
        const bonus = (this.damage.subtotal * percent) / 100
        this.damage.subtotal += bonus
        onApplied?.(bonus)
    }

    addPercent(stat: AttributeStatus, percent: number) {
        if (stat === "attackDamage") return this.addDamagePercent(percent)
        const baseValue = this.owner[stat]
        this.owner[stat] += (baseValue * percent) / 100
    }

    addValue(stat: AttributeStatus, value: number) {
        if (stat === "attackDamage") {
            this.damage.subtotal += value
            return
        }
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
