import type { CharacterLevelScaledStats } from "../../../creature/CreatureProfile"
import { bossPromotion } from "./AdventureBalance"

type Scaled = keyof CharacterLevelScaledStats
const clamp = (v: number, [lo, hi]: readonly number[]) => Math.min(hi, Math.max(lo, v))

/** Mean of the original bosses' scaled stats: the yardstick every promoted species meets. */
export function bossReference(bosses: readonly Readonly<CharacterLevelScaledStats>[]): CharacterLevelScaledStats {
    const mean = (k: Scaled) => bosses.reduce((s, b) => s + b[k], 0) / bosses.length
    return { baseMaxHealth: mean("baseMaxHealth"), baseAttackDamage: mean("baseAttackDamage"), baseAbilityPower: mean("baseAbilityPower") }
}

/**
 * Adventure-only promotion of a species to floor boss, before floor and party scaling.
 * An original boss keeps its own profile. Range, speed, armor and resources are untouched.
 */
export function promoteBoss(
    monster: string,
    profile: Readonly<CharacterLevelScaledStats>,
    reference: Readonly<CharacterLevelScaledStats>,
    original: boolean,
): CharacterLevelScaledStats {
    if (original) return { baseMaxHealth: profile.baseMaxHealth, baseAttackDamage: profile.baseAttackDamage, baseAbilityPower: profile.baseAbilityPower }
    const { spread, common, health, offense, lineage } = bossPromotion
    const stat = (k: Scaled, range: readonly number[]) =>
        reference[k] * clamp(Math.pow(Math.max(profile[k], 1e-6) / common[k], spread), range)
    return {
        baseMaxHealth: stat("baseMaxHealth", health) * (lineage[monster] ?? 1),
        baseAttackDamage: stat("baseAttackDamage", offense),
        baseAbilityPower: stat("baseAbilityPower", offense),
    }
}
