import type { Aura } from "../../systems/Aura/Aura"
import { computeCreatureSpeeds, computeCreatureStats } from "../CreatureProfile"
import type { AttributeStatus, Creature } from "../Creature"
import { CreatureAttackDamage } from "./CreatureAttackDamage"
import { FinalStatMultiplier } from "./FinalStatMultiplier"

/**
 * Round attributes of a creature: the stats derived from its base profile, the single
 * refresh pass that rebuilds them with every modifier layer (items, traits, augments,
 * auras), and the aura and augment layers themselves. The pass flag (`isRefreshing`) and
 * the aura set (`auras`) stay on the creature, where items and traits read them.
 */
export class CreatureAttributes {
    private static readonly rebirth = {}
    private rebirthFactor = 0
    private combatStackFactor = 0
    private combatPower = 0
    private evolutionHealth=0
    private evolutionDamage=0
    private evolutionPower=0

    setEvolution(factor:number,power:number){
        const u=this.owner
        this.evolutionDamage=u.baseAttackDamage*factor
        this.evolutionPower=u.baseAbilityPower*power
        this.damage.set(this,factor?{flat:this.evolutionDamage,percent:0}:undefined)
        this.power.set("evolution",power?{flat:this.evolutionPower,percent:0}:undefined)
        const health=u.baseMaxHealth*factor
        u.maxHealth+=health-this.evolutionHealth
        this.evolutionHealth=health
    }

    /** Flat contribution after item subtotals, before final amplification. */
    setRebirth(factor?: number) {
        this.rebirthFactor = factor ?? 0
        this.damage.set(CreatureAttributes.rebirth, factor ? { flat: this.owner.baseAttackDamage * factor, percent: 0 } : undefined)
        this.power.set("trait:Deatheater", factor ? { flat: this.owner.baseAbilityPower * factor, percent: 0 } : undefined)
    }
    /** Base-stat gains from combat stay independent of relative equipment stacks. */
    addBaseCombatStacks(factor: number) {
        this.combatStackFactor += factor
        this.addValue("attackDamage", this.owner.baseAttackDamage * factor)
        this.addValue("abilityPower", this.owner.baseAbilityPower * factor)
    }

    /** Timed expedition AP is earned after equipment percentages have been applied. */
    addCombatPower(amount: number) {
        this.combatPower += amount
        this.addValue("abilityPower", amount)
    }

    private get equipmentPower() {
        return this.power.subtotal - this.combatPower - this.evolutionPower
    }

    addEquipmentPowerPercent(percent: number) {
        this.addValue("abilityPower", this.equipmentPower * percent / 100)
    }

    /** Include fixed gear and earlier relative stacks, regardless of combat event order. */
    addEquipmentStack(percent: number) {
        const excluded = this.rebirthFactor + this.combatStackFactor
        const ad = this.damage.subtotal - this.owner.baseAttackDamage * excluded - this.evolutionDamage
        const ap = this.equipmentPower - this.owner.baseAbilityPower * excluded
        this.addValue("attackDamage", ad * percent / 100)
        this.addValue("abilityPower", ap * percent / 100)
    }
    readonly damage = new CreatureAttackDamage()
    private relativeDamage?: { percent: number; onApplied?: (bonus: number) => void }[]
    readonly power = new FinalStatMultiplier()
    /** Live percentage for AP conversion; flat sources may change between rebuilds. */
    druidBonus = 0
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
        const { attackDamage, abilityPower, ...stats } = computeCreatureStats(this.owner)
        this.damage.reset(attackDamage)
        this.power.reset(abilityPower)
        this.rebirthFactor = 0
        this.combatStackFactor = 0
        this.combatPower = 0
        this.evolutionDamage=this.evolutionHealth=this.evolutionPower=0
        this.druidBonus = 0
        Object.assign(this.owner, stats)
        this.owner.armorPenetration = 0
    }

    private assimilationSpeed = 0

    setAssimilationSpeed(factor = 0) {
        const speed = this.owner.attackSpeed - this.assimilationSpeed
        this.assimilationSpeed = speed * factor
        this.owner.attackSpeed = speed + this.assimilationSpeed
    }

    calculateSpeeds() {
        this.assimilationSpeed = 0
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
        if (stat === "attackDamage") return this.addDamagePercent(percent)
        if (stat === "abilityPower") return this.addPowerPercent(percent)
        const baseValue = this.owner[stat] - (stat === "attackSpeed" ? this.assimilationSpeed : 0)
        this.owner[stat] += (baseValue * percent) / 100
    }

    addValue(stat: AttributeStatus, value: number) {
        if (stat === "attackDamage") {
            this.damage.subtotal += value
            return
        }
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
