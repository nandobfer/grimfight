/**
 * Nevasca of the Skeleton Cryomancer: the same geometry, warning and damage in the Tower and in
 * the Adventure. Pure values and formulas, without Phaser.
 */
export const cryomancerBlizzard = {
    /** Circle around the point where the target stood when the cast started (px). */
    radius: 52,
    /** Warning before the impact (combat ms). */
    warning: 1100,
    /** Farthest target the Adventure Cryomancer casts at (px), a little beyond its basic attack. */
    reach: 195,
    /** Share of the original attack damage the Nevasca dealt, now carried by the ability power. */
    attackDamageRatio: 1.3,
} as const

/** Mana of the Cryomancers driven by the Adventure AI: a cast roughly every few seconds of combat. */
export const adventureCryomancerMana = {
    baseMaxMana: 100,
    baseManaPerSecond: 34.5,
    baseManaPerAttack: 0,
} as const

/** Original offensive profile the coefficient is calibrated on (before floor or difficulty scaling). */
export interface BlizzardProfile {
    readonly baseAttackDamage: number
    readonly baseAbilityPower: number
}

/** Damage per point of effective ability power: the original Nevasca at the original profile. */
export function blizzardCoefficient(profile: BlizzardProfile): number {
    if (!(profile.baseAbilityPower > 0)) return 0
    return (profile.baseAttackDamage * cryomancerBlizzard.attackDamageRatio) / profile.baseAbilityPower
}

/** Damage before mitigation: grows only with the effective ability power. */
export function blizzardDamage(abilityPower: number, profile: BlizzardProfile): number {
    if (!Number.isFinite(abilityPower) || abilityPower <= 0) return 0
    return abilityPower * blizzardCoefficient(profile)
}
