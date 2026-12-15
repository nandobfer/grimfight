import { describe, expect, it } from "vitest"
import {
    applyCharacterLevel,
    applyCharacterLevelUp,
    CHARACTER_LEVEL_UP_MULTIPLIER,
    computeCreatureSpeeds,
    computeCreatureStats,
    CREATURE_PROFILE_KEYS,
    resolveCreatureProfile,
    scaledMonsterBaseScale,
    scaleMonsterStats,
    type CreatureProfile,
    type CreatureProfileOverrides,
} from "../../src/game/creature/CreatureProfile"
import { buildCharacterSheet } from "../../src/game/creature/character/CharacterSheet"

const rootProfile: CreatureProfile = {
    baseScale: 1,
    baseMaxHealth: 100,
    baseAttackSpeed: 1,
    baseAttackDamage: 10,
    baseAbilityPower: 20,
    baseAttackRange: 1,
    baseMaxMana: 50,
    baseManaPerSecond: 5,
    baseManaPerAttack: 5,
    baseManaOnHit: 1,
    baseArmor: 0,
    baseSpeed: 40,
    baseCritChance: 10,
    baseCritDamageMultiplier: 2,
    baseLifesteal: 0,
    abilityName: "Root",
}

class Root {
    static readonly profile: CreatureProfileOverrides = rootProfile
}
class Middle extends Root {
    static override readonly profile: CreatureProfileOverrides = { baseMaxHealth: 300, abilityName: "Middle" }
}
class Leaf extends Middle {
    static override readonly profile: CreatureProfileOverrides = { baseAttackDamage: 33 }
}
class Silent extends Leaf {}
class Incomplete {
    static readonly profile: CreatureProfileOverrides = { baseMaxHealth: 1 }
}

describe("static creature profile", () => {
    it("merges the class chain from the root down to the concrete class", () => {
        const leaf = resolveCreatureProfile(Leaf)

        expect(leaf.baseAttackDamage).toBe(Leaf.profile.baseAttackDamage)
        expect(leaf.baseMaxHealth).toBe(Middle.profile.baseMaxHealth)
        expect(leaf.abilityName).toBe(Middle.profile.abilityName)
        expect(leaf.baseSpeed).toBe(rootProfile.baseSpeed)
        // A class without its own profile inherits its parent's resolution.
        expect(resolveCreatureProfile(Silent)).toEqual(leaf)
        // A parent is not affected by what its children change.
        expect(resolveCreatureProfile(Root)).toEqual(rootProfile)
    })

    it("returns a fresh copy so a live creature never mutates the shared profile", () => {
        const first = resolveCreatureProfile(Leaf)
        first.baseMaxHealth = -1

        expect(resolveCreatureProfile(Leaf).baseMaxHealth).toBe(Middle.profile.baseMaxHealth)
    })

    it("rejects a chain that leaves an attribute undefined", () => {
        expect(() => resolveCreatureProfile(Incomplete)).toThrow(/missing/)
        expect(CREATURE_PROFILE_KEYS.length).toBe(Object.keys(rootProfile).length)
    })

    it("computes round stats from the base attributes", () => {
        const stats = computeCreatureStats(rootProfile)
        const speeds = computeCreatureSpeeds(rootProfile)

        expect(stats.maxHealth).toBe(rootProfile.baseMaxHealth)
        expect(stats.attackDamage).toBe(rootProfile.baseAttackDamage)
        expect(stats.abilityPower).toBe(rootProfile.baseAbilityPower)
        expect(stats.maxMana).toBe(rootProfile.baseMaxMana)
        expect(stats.shield).toBe(0)
        expect(speeds).toEqual({ attackSpeed: rootProfile.baseAttackSpeed, speed: rootProfile.baseSpeed })
    })

    it("applies character levels one step at a time, only on the scaled attributes", () => {
        const stepByStep = { ...rootProfile }
        for (let step = 0; step < 4; step++) applyCharacterLevelUp(stepByStep)

        const byLevel = { ...rootProfile }
        applyCharacterLevel(byLevel, 5)

        expect(byLevel).toEqual(stepByStep)
        expect(byLevel.baseMaxHealth).toBeCloseTo(rootProfile.baseMaxHealth * CHARACTER_LEVEL_UP_MULTIPLIER ** 4)
        expect(byLevel.baseAttackSpeed).toBe(rootProfile.baseAttackSpeed)

        const levelOne = { ...rootProfile }
        applyCharacterLevel(levelOne, 1)
        expect(levelOne).toEqual(rootProfile)
    })

    it("builds a character sheet at a level from the profile alone", () => {
        const sheet = buildCharacterSheet("leaf", resolveCreatureProfile(Leaf), 3)
        const expected = { ...resolveCreatureProfile(Leaf) }
        applyCharacterLevel(expected, 3)

        expect(sheet.name).toBe("leaf")
        expect(sheet.level).toBe(3)
        expect(sheet.abilityName).toBe(Middle.profile.abilityName)
        expect(sheet.maxHealth).toBe(expected.baseMaxHealth)
        expect(sheet.abilityPower).toBe(expected.baseAbilityPower)
        expect(sheet.placement).toBeNull()
    })

    it("scales monsters proportionally and only grows their size", () => {
        const once = { ...rootProfile }
        scaleMonsterStats(once, 2)
        const twice = { ...rootProfile }
        scaleMonsterStats(twice, 4)

        expect(once.baseAttackDamage / rootProfile.baseAttackDamage).toBeCloseTo(2)
        expect(twice.baseAttackDamage / once.baseAttackDamage).toBeCloseTo(2)
        expect(twice.baseMaxHealth / once.baseMaxHealth).toBeCloseTo(2)
        expect(scaledMonsterBaseScale(1, 3)).toBeGreaterThan(scaledMonsterBaseScale(1, 1))
        expect(scaledMonsterBaseScale(1, 1)).toBeGreaterThan(1)
    })
})
