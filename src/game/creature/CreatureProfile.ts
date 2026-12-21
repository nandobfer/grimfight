/**
 * Static creature profile: the base attributes a creature class declares, readable without
 * building the creature (no sprite, body, bars or effects). Every class in the creature
 * hierarchy may declare `static profile` with only the values it changes; the resolved
 * profile merges the chain from `Creature` down to the concrete class.
 *
 * The instance copies the resolved profile in its constructor, and the formulas below are the
 * single source used both by live creatures and by lightweight definitions (store offers,
 * encounter planning, challenge rating).
 */

export interface CreatureBaseStats {
    baseScale: number
    baseMaxHealth: number
    baseAttackSpeed: number
    baseAttackDamage: number
    baseAbilityPower: number
    baseAttackRange: number
    baseMaxMana: number
    baseManaPerSecond: number
    baseManaPerAttack: number
    baseManaOnHit: number
    /** incremental, base + x + y */
    baseArmor: number
    baseSpeed: number
    /** incremental, base + x + y */
    baseCritChance: number
    baseCritDamageMultiplier: number
    /** incremental, base + x + y */
    baseLifesteal: number
}

export interface CreatureProfile extends CreatureBaseStats {
    abilityName: string
}

export type CreatureProfileOverrides = Partial<CreatureProfile>

export const CREATURE_PROFILE_KEYS = [
    "baseScale",
    "baseMaxHealth",
    "baseAttackSpeed",
    "baseAttackDamage",
    "baseAbilityPower",
    "baseAttackRange",
    "baseMaxMana",
    "baseManaPerSecond",
    "baseManaPerAttack",
    "baseManaOnHit",
    "baseArmor",
    "baseSpeed",
    "baseCritChance",
    "baseCritDamageMultiplier",
    "baseLifesteal",
    "abilityName",
] as const satisfies readonly (keyof CreatureProfile)[]

/** A class (constructor) that may declare its own `static profile`. */
export type ProfiledClass = abstract new (...args: never[]) => unknown

const resolvedProfiles = new WeakMap<ProfiledClass, Readonly<CreatureProfile>>()

function ownProfile(ctor: object): CreatureProfileOverrides | undefined {
    if (!Object.prototype.hasOwnProperty.call(ctor, "profile")) return undefined
    return (ctor as { profile?: CreatureProfileOverrides }).profile
}

/** Merges the `static profile` of every class in the chain, root first. Returns a fresh copy. */
export function resolveCreatureProfile(ctor: ProfiledClass): CreatureProfile {
    let resolved = resolvedProfiles.get(ctor)
    if (!resolved) {
        const chain: object[] = []
        for (let current: object | null = ctor; current && current !== Function.prototype; current = Object.getPrototypeOf(current)) {
            chain.unshift(current)
        }

        const merged: CreatureProfileOverrides = {}
        for (const link of chain) Object.assign(merged, ownProfile(link))

        const missing = CREATURE_PROFILE_KEYS.filter((key) => merged[key] === undefined)
        if (missing.length) {
            throw new Error(`Creature profile of ${ctor.name} is missing: ${missing.join(", ")}`)
        }

        resolved = Object.freeze(merged as CreatureProfile)
        resolvedProfiles.set(ctor, resolved)
    }
    return { ...resolved }
}

export interface CreatureComputedStats {
    maxHealth: number
    attackDamage: number
    attackRange: number
    abilityPower: number
    maxMana: number
    manaPerSecond: number
    manaPerAttack: number
    armor: number
    critChance: number
    critDamageMultiplier: number
    lifesteal: number
    manaOnHit: number
    shield: number
}

export interface CreatureComputedSpeeds {
    attackSpeed: number
    speed: number
}

/** Stats a creature starts each round with, before items, traits, augments and auras. */
export function computeCreatureStats(base: CreatureBaseStats): CreatureComputedStats {
    return {
        maxHealth: base.baseMaxHealth,
        attackDamage: base.baseAttackDamage,
        attackRange: base.baseAttackRange,
        abilityPower: base.baseAbilityPower,
        maxMana: base.baseMaxMana,
        manaPerSecond: base.baseManaPerSecond,
        manaPerAttack: base.baseManaPerAttack,
        armor: base.baseArmor,
        critChance: base.baseCritChance,
        critDamageMultiplier: base.baseCritDamageMultiplier,
        lifesteal: base.baseLifesteal,
        manaOnHit: base.baseManaOnHit,
        shield: 0,
    }
}

export function computeCreatureSpeeds(base: Pick<CreatureBaseStats, "baseAttackSpeed" | "baseSpeed">): CreatureComputedSpeeds {
    return { attackSpeed: base.baseAttackSpeed, speed: base.baseSpeed }
}

export const CHARACTER_LEVEL_UP_MULTIPLIER = 1.5

export type CharacterLevelScaledStats = Pick<CreatureBaseStats, "baseMaxHealth" | "baseAttackDamage" | "baseAbilityPower">

/** One character level up, applied in place (the same step the live character runs). */
export function applyCharacterLevelUp(stats: CharacterLevelScaledStats): void {
    stats.baseMaxHealth *= CHARACTER_LEVEL_UP_MULTIPLIER
    stats.baseAttackDamage *= CHARACTER_LEVEL_UP_MULTIPLIER
    stats.baseAbilityPower *= CHARACTER_LEVEL_UP_MULTIPLIER
}

/** Applies every level up from level 1 to `level`, step by step, in place. */
export function applyCharacterLevel(stats: CharacterLevelScaledStats, level: number): void {
    for (let current = 1; current < level; current++) applyCharacterLevelUp(stats)
}

export const MONSTER_HEALTH_SCALE_FACTOR = 1.25
export const MONSTER_SIZE_BASE_GROWTH = 1.1
export const MONSTER_SIZE_LOG_GROWTH = 0.25

export type MonsterScaledStats = Pick<CreatureBaseStats, "baseMaxHealth" | "baseAttackDamage" | "baseAbilityPower">

/** Monster stat scaling toward a challenge rating, applied in place. */
export function scaleMonsterStats(stats: MonsterScaledStats, mult: number): void {
    stats.baseMaxHealth *= mult * MONSTER_HEALTH_SCALE_FACTOR
    stats.baseAttackDamage *= mult
    stats.baseAbilityPower *= mult
}

export function scaledMonsterBaseScale(baseScale: number, mult: number, maxScale = Infinity): number {
    return Math.min(maxScale, baseScale * (MONSTER_SIZE_BASE_GROWTH + Math.log2(mult + 1) * MONSTER_SIZE_LOG_GROWTH))
}
