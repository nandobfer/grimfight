import { describe, expect, it } from "vitest"
import { ascensionBonus, initialBonus, proportionalHealth } from "../../src/game/systems/Items/artifact/TalismanOfAscensionRules"

describe("Talisman Of Ascension", () => {
    it.each([
        [100, 120, 160],
        [25, 30, 40],
        [0, 0, 0],
        [0.75, 0.9, 1.2],
    ])("triples only the contribution on %s", (base, equipped, ascended) => {
        const bonus = initialBonus(base)
        expect(base + bonus).toBeCloseTo(equipped)
        expect(base + bonus + ascensionBonus(bonus)).toBeCloseTo(ascended)
    })

    it("includes earlier bonuses but leaves subsequent gains alone", () => {
        const bonus = initialBonus(80 + 20)
        expect(100 + bonus + 30 + ascensionBonus(bonus)).toBe(190)
    })

    it.each([[120, 160], [60, 80], [30, 40], [0, 0], [150, 160]])("preserves the health fraction at %s HP", (hp, expected) => {
        expect(proportionalHealth(hp, 120, 160)).toBe(expected)
    })

    it.each([0, -1, NaN, Infinity])("handles an invalid maximum of %s", (max) => {
        expect(proportionalHealth(50, max, 160)).toBe(0)
        expect(proportionalHealth(50, 120, max)).toBe(0)
    })
})
