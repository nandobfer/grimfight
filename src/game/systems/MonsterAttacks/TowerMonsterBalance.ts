import type { BossAttack } from "./MonsterAttackPatterns"

/**
 * Infinite Tower tuning of the dungeon species' abilities. The Adventure keeps its own values
 * (AdventureBalance); nothing here changes the shared strike definitions.
 */

/** Attack range unit of the Tower combat, in px (independent of the drawn cell size). */
export const TOWER_RANGE_UNIT = 64

export type CommonAbilityName = 'kobold_raider' | 'drake' | 'kobold_bomber' | "ice_elemental" | "forest_wolf" | "forest_spider" | "infernal_brute" | "wraith" | "solar_construct" | "celestial_sentinel" | "void_watcher" | "abyssal_crawler"

export interface CommonAbilityBalance {
    /** Warning before the impact (ms of combat time). */
    warning: number
    /** Circle radius, or the strip half width (px). */
    radius: number
    /** Damage as a share of the caster's attack damage. */
    attackDamageRatio: number
}

export const towerCommonAbilities: Record<CommonAbilityName, CommonAbilityBalance> = {
    kobold_raider: { warning: 710, radius: 19, attackDamageRatio: 1.35 },
    drake: { warning: 1020, radius: 32, attackDamageRatio: 1.5 },
    kobold_bomber: { warning: 1220, radius: 65, attackDamageRatio: 1.65 },
    solar_construct: { warning: 940, radius: 23, attackDamageRatio: 1.45 },
    celestial_sentinel: { warning: 790, radius: 108, attackDamageRatio: 1.55 },
    void_watcher: { warning: 900, radius: 63, attackDamageRatio: 1.35 },
    abyssal_crawler: { warning: 720, radius: 25, attackDamageRatio: 1.3 },
    ice_elemental: { warning: 800, radius: 86, attackDamageRatio: 1.3 },
    forest_wolf: { warning: 500, radius: 27, attackDamageRatio: 1.3 },
    infernal_brute: { warning: 810, radius: 113, attackDamageRatio: 1.6 },
    wraith: { warning: 850, radius: 57, attackDamageRatio: 1.2 },
    forest_spider: { warning: 800, radius: 52, attackDamageRatio: 1.3 },
}

export const towerBossBalance = {
    /** Effective maximum mana once the boss preparation ran (`makeBoss`). */
    maxMana: 70,
    /** Share of each strike's original damage factor. */
    damageShare: 0.2,
    /** Warning windows (ms) of the close strikes and of the wide specials. */
    closeWarning: { min: 500, max: 700 },
    wideWarning: { min: 800, max: 1000 },
    /** How much of the original warning is kept before clamping into the window. */
    warningScale: 0.8,
    /** Reach of cones and of origin circles, in range units. */
    coneReach: 2,
    /** At most this many targeted circles per cast. */
    targetedCircles: 2,
    /** Radius of targeted circles, in range units. */
    targetedRadius: 0.8,
    /** Longest charge / radial lane, in range units. */
    chargeReach: 4,
    /** Parallel lanes keep at least this share of their spacing free between them. */
    laneGap: 1 / 3,
    /** Largest base scale a promoted boss reaches on high floors. */
    maxBossScale: 2.2,
}

/** A close strike (it approaches its target before swinging). */
export const isCloseStrike = (attack: BossAttack) => attack.approach !== undefined

/** Warning duration of a boss strike in the Tower, derived from its original duration. */
export function towerStrikeWarning(attack: BossAttack): number {
    const window = isCloseStrike(attack) ? towerBossBalance.closeWarning : towerBossBalance.wideWarning
    return Math.min(window.max, Math.max(window.min, attack.duration * towerBossBalance.warningScale))
}

/** Damage factor of a boss strike in the Tower (the share keeps the ratio between strikes). */
export const towerStrikeFactor = (attack: BossAttack) => attack.factor * towerBossBalance.damageShare
