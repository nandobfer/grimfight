import { describe, expect, it } from "vitest"
import {
    adventureCryomancerMana,
    blizzardCoefficient,
    blizzardDamage,
    cryomancerBlizzard,
} from "../../src/game/systems/MonsterAttacks/CryomancerBlizzardBalance"

const profile = { baseAttackDamage: 30, baseAbilityPower: 50 }

describe("Nevasca balance", () => {
    it("deals the original Nevasca damage at the original profile", () => {
        expect(blizzardDamage(profile.baseAbilityPower, profile)).toBeCloseTo(profile.baseAttackDamage * cryomancerBlizzard.attackDamageRatio, 9)
    })

    it("is proportional to the effective ability power only", () => {
        const base = blizzardDamage(80, profile)
        expect(blizzardDamage(160, profile)).toBeCloseTo(base * 2, 9)
        expect(blizzardDamage(40, profile)).toBeCloseTo(base / 2, 9)
    })

    it("applies a floor or difficulty multiplier once, even when it scales both attack and ability power", () => {
        const factor = 1.7
        const scaled = { baseAttackDamage: profile.baseAttackDamage * factor, baseAbilityPower: profile.baseAbilityPower * factor }
        // The coefficient comes from the original profile; the effective AP carries the scaling.
        expect(blizzardDamage(scaled.baseAbilityPower, profile)).toBeCloseTo(blizzardDamage(profile.baseAbilityPower, profile) * factor, 9)
        // A scaled profile keeps the same coefficient: the ratio between the two bases is unchanged.
        expect(blizzardCoefficient(scaled)).toBeCloseTo(blizzardCoefficient(profile), 9)
    })

    it("stays finite and non-negative for valid inputs and degenerate profiles", () => {
        for (const ap of [0, 1, 50, 1e6]) {
            const value = blizzardDamage(ap, profile)
            expect(Number.isFinite(value)).toBe(true)
            expect(value).toBeGreaterThanOrEqual(0)
        }
        expect(blizzardDamage(-10, profile)).toBe(0)
        expect(blizzardDamage(Number.NaN, profile)).toBe(0)
        expect(blizzardDamage(100, { baseAttackDamage: 30, baseAbilityPower: 0 })).toBe(0)
    })

    it("keeps the Adventure mana coherent: a full bar regenerates within a few seconds and attacks give none", () => {
        const { baseMaxMana, baseManaPerSecond, baseManaPerAttack } = adventureCryomancerMana
        expect(baseMaxMana).toBeGreaterThan(0)
        expect(baseManaPerSecond).toBeGreaterThan(0)
        expect(baseManaPerAttack).toBe(0)
        const regen = (baseMaxMana / baseManaPerSecond) * 1000
        expect(regen + cryomancerBlizzard.warning).toBeGreaterThan(3500)
        expect(regen + cryomancerBlizzard.warning).toBeLessThan(4500)
    })
})
