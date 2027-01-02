import {
    applyCharacterLevel,
    computeCreatureSpeeds,
    computeCreatureStats,
    type CreatureComputedSpeeds,
    type CreatureComputedStats,
    type CreatureProfile,
} from "../CreatureProfile"
import { characterDisplayName } from "../CharacterDisplayName"
import { convertedPower } from "../classes/BolorSpores"

export type CharacterPlacement = "front" | "middle" | "back"

/**
 * What an ability description reads. A live character fills it with its current stats
 * (items, traits and auras included); a lightweight definition fills it with the stats a
 * fresh unit of a given level has, off the board and without a team.
 */
export interface CharacterSheet extends CreatureComputedStats, CreatureComputedSpeeds {
    evolution?: number
    convertedPower?: number
    name: string
    /** Name the player sees (`characterDisplayName`); `name` stays the registry key. */
    displayName: string
    level: number
    abilityName: string
    baseAbilityPower: number
    baseAttackSpeed: number
    baseCritDamageMultiplier: number
    destinyRolls: number
    placement: CharacterPlacement | null
}

/** Fate rolls a character makes before any Destiny bonus. */
export const DEFAULT_DESTINY_ROLLS = 1

/** Sheet of a fresh unit at `level`, built only from the class profile. */
export function buildCharacterSheet(name: string, profile: CreatureProfile, level: number): CharacterSheet {
    const base: CreatureProfile = { ...profile }
    applyCharacterLevel(base, level)

    const stats = computeCreatureStats(base)
    return {
        ...stats,
        ...(name==="bolor" && {
            convertedPower:convertedPower(stats.abilityPower),
            attackDamage:stats.attackDamage+convertedPower(stats.abilityPower), abilityPower:0,
        }),
        ...computeCreatureSpeeds(base),
        name,
        displayName: characterDisplayName(name),
        level,
        abilityName: base.abilityName,
        baseAbilityPower: base.baseAbilityPower,
        baseAttackSpeed: base.baseAttackSpeed,
        baseCritDamageMultiplier: base.baseCritDamageMultiplier,
        destinyRolls: DEFAULT_DESTINY_ROLLS,
        placement: null,
    }
}

type CharacterSheetSource = Omit<CharacterSheet, "placement" | "displayName">

/** Copies the sheet fields of a live character (its current stats). */
export function characterSheetFrom(source: CharacterSheetSource, placement: CharacterPlacement | null = null): CharacterSheet {
    return {
        name: source.name,
        displayName: characterDisplayName(source.name),
        level: source.level,
        abilityName: source.abilityName,
        maxHealth: source.maxHealth,
        attackDamage: source.attackDamage,
        attackRange: source.attackRange,
        abilityPower: source.abilityPower,
        maxMana: source.maxMana,
        manaPerSecond: source.manaPerSecond,
        manaPerAttack: source.manaPerAttack,
        armor: source.armor,
        critChance: source.critChance,
        critDamageMultiplier: source.critDamageMultiplier,
        lifesteal: source.lifesteal,
        manaOnHit: source.manaOnHit,
        shield: source.shield,
        attackSpeed: source.attackSpeed,
        speed: source.speed,
        baseAbilityPower: source.baseAbilityPower,
        baseAttackSpeed: source.baseAttackSpeed,
        baseCritDamageMultiplier: source.baseCritDamageMultiplier,
        destinyRolls: source.destinyRolls,
        placement,
    }
}
