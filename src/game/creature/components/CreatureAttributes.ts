import type { Aura } from "../../systems/Aura/Aura"
import { computeCreatureSpeeds, computeCreatureStats } from "../CreatureProfile"
import type { AttributeStatus, Creature } from "../Creature"
import { FinalStatMultiplier } from "./FinalStatMultiplier"

/**
 * Round attributes of a creature: the stats derived from its base profile, the single
 * refresh pass that rebuilds them with every modifier layer (items, traits, augments,
 * auras), and the aura and augment layers themselves. The pass flag (`isRefreshing`) and
 * the aura set (`auras`) stay on the creature, where items and traits read them.
 */
export class CreatureAttributes {
    readonly power = new FinalStatMultiplier()
    private relativePower?: { percent: number; onApplied?: (bonus: number) => void }[]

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
        const { abilityPower, ...stats } = computeCreatureStats(this.owner)
        this.power.reset(abilityPower)
        Object.assign(this.owner, stats)
        this.owner.armorPenetration = 0
    }

    calculateSpeeds() {
        Object.assign(this.owner, computeCreatureSpeeds(this.owner))
    }

    /** Defer only relative equipment AP, preserving the order of all other item effects. */
    withFlatPowerFirst(apply: () => void) {
        const pending: NonNullable<typeof this.relativePower> = []
        this.relativePower = pending
        try {
            apply()
        } finally {
            this.relativePower = undefined
        }
        // Sources that remember their own bonus (Talisman) snapshot before ordinary percentages.
        for (const { percent, onApplied } of pending) if (onApplied) this.addPowerPercent(percent, onApplied)
        for (const { percent, onApplied } of pending) if (!onApplied) this.addPowerPercent(percent)
    }

    addPowerPercent(percent: number, onApplied?: (bonus: number) => void) {
        if (this.relativePower) {
            this.relativePower.push({ percent, onApplied })
            return
        }
        const bonus = (this.power.subtotal * percent) / 100
        this.power.subtotal += bonus
        onApplied?.(bonus)
    }

    addPercent(stat: AttributeStatus, percent: number) {
        if (stat === "abilityPower") return this.addPowerPercent(percent)
        const baseValue = this.owner[stat]
        this.owner[stat] += (baseValue * percent) / 100
    }

    addValue(stat: AttributeStatus, value: number) {
        if (stat === "abilityPower") {
            this.power.subtotal += value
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
