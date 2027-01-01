/**
 * Damage resolution of a creature (Phaser-free): armor mitigation, fully blocked hits,
 * shield absorption and what is left for health.
 */

import type { DamageType } from "../../ui/DamageNumbers"

/** Only the primary hit opts in; damage type and chart labels do not imply an attack. */
export type DamageOrigin = "basic-attack" | "lunar-quiver"

export interface IncomingDamage {
    damage: number
    type: DamageType
    armor: number
    armorPenetration?: number
    shield: number
}

export interface ResolvedDamage {
    /** "block" when nothing gets through the armor, otherwise the incoming type. */
    type: DamageType
    /** Damage after mitigation (shield included), the value shown and counted. */
    finalDamage: number
    absorbed: number
    healthDamage: number
    shieldLeft: number
    /** The hit emptied a shield that was up. */
    shieldBroken: boolean
}

/** True damage ignores armor; any other type is reduced by it and never goes below zero. */
export function mitigatedDamage(damage: number, type: DamageType, armor: number): number {
    if (type === "true") return damage
    return Math.max(0, damage * (1 - armor / 100))
}

/** Threshold protection and final mitigation must use the same armor for each hit. */
export function effectiveArmor(armor: number, armorPenetration = 0): number {
    return armor * (1 - armorPenetration)
}

export type DamageHit = IncomingDamage & { healthBefore: number }

/** Compare the original decimal inputs without rounding either side of a close hit. */
export function hitReachesHealthRatio(hit: DamageHit, maxHealth: number, ratio: number): boolean {
    const values = [
        hit.healthBefore, maxHealth, ratio, Math.max(0, hit.shield), Math.max(0, hit.damage),
        hit.type === "true" ? 0 : hit.armor, hit.armorPenetration ?? 0,
    ]
    if (!values.every(Number.isFinite)) return false

    // Use a common decimal unit, including for inputs written in scientific notation.
    const parts = values.map(value => {
        const [mantissa, exponent] = value.toExponential().split("e")
        const fraction = mantissa.split(".")[1] ?? ""
        return { digits: BigInt(mantissa.replace(".", "")), places: fraction.length - Number(exponent) }
    })
    const places = Math.max(0, ...parts.map(part => part.places))
    const unit = 10n ** BigInt(places)
    const [before, maximum, threshold, shield, damage, armor, penetration] = parts.map(part => part.digits * 10n ** BigInt(places - part.places))

    // Apply penetration only after conversion. Both defense and needed are scaled by unit².
    const defense = armor * (unit - penetration)
    const needed = before * unit - maximum * threshold
    return needed <= 0n || damage * (100n * unit * unit - defense) >= 100n * unit * (needed + shield * unit)
}

export function resolveIncomingDamage({ damage, type, armor, armorPenetration, shield }: IncomingDamage): ResolvedDamage {
    const finalDamage = mitigatedDamage(damage, type, effectiveArmor(armor, armorPenetration))
    let healthDamage = Math.max(0, finalDamage)
    let absorbed = 0
    let shieldLeft = shield
    let shieldBroken = false

    if (shield > 0 && healthDamage > 0) {
        absorbed = Math.min(shield, healthDamage)
        shieldLeft = shield - absorbed
        healthDamage -= absorbed
        shieldBroken = shieldLeft === 0
    }

    return { type: finalDamage <= 0 ? "block" : type, finalDamage, absorbed, healthDamage, shieldLeft, shieldBroken }
}

/** Health after a heal, never above the maximum. */
export function healedHealth(health: number, maxHealth: number, value: number): number {
    return Math.min(maxHealth, health + value)
}

/** Shield after a gain, between zero and the maximum health. */
export function grantedShield(shield: number, value: number, maxHealth: number): number {
    return Math.min(maxHealth, Math.max(0, shield + value))
}
