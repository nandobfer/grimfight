import { describe, expect, it } from "vitest"
import {
    calculateRagnarosLavaRetaliationDamage,
    getRagnarosLavaConePoints,
    isPointInsideRagnarosLavaCone,
    RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS,
    RAGNAROS_LAVA_RETALIATION_HALF_ANGLE as half,
    RAGNAROS_LAVA_RETALIATION_RANGE,
} from "../../src/game/creature/classes/RagnarosLavaRetaliation"

describe("Ragnaros Lava Retaliation", () => {
    it("includes the apex, both boundaries and the far arc without widening the sector", () => {
        const r = RAGNAROS_LAVA_RETALIATION_RANGE
        const origin = { x: 0, y: 0 }
        const contains = (x: number, y: number) => isPointInsideRagnarosLavaCone(origin, { x, y }, 0)
        expect(contains(0, 0)).toBe(true)
        expect(contains(r, 0)).toBe(true)
        expect(contains(r + .001, 0)).toBe(false)
        for (const sign of [-1, 1]) {
            const edge = Math.tan(half) * r / 2
            expect(contains(r / 2, sign * edge)).toBe(true)
            expect(contains(r / 2, sign * (edge + .001))).toBe(false)
            expect(contains(r / 2, sign * (edge - .001))).toBe(true)
        }
    })
    it("calculates finite AP-based retaliation damage", () => {
        const abilityPower = 120
        const baseDamage = calculateRagnarosLavaRetaliationDamage(abilityPower)
        const amplifiedDamage = calculateRagnarosLavaRetaliationDamage(abilityPower, 1.5)

        expect(Number.isFinite(baseDamage)).toBe(true)
        expect(baseDamage).toBeGreaterThanOrEqual(0)
        expect(amplifiedDamage).toBeCloseTo(baseDamage * 1.5)
    })

    it("exposes a positive finite cooldown", () => {
        expect(Number.isFinite(RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS)).toBe(true)
        expect(RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS).toBeGreaterThan(0)
    })

    it("detects points inside the forward lava cone", () => {
        const origin = { x: 0, y: 0 }
        const angle = 0

        expect(isPointInsideRagnarosLavaCone(origin, { x: RAGNAROS_LAVA_RETALIATION_RANGE * 0.5, y: 0 }, angle)).toBe(true)
        expect(isPointInsideRagnarosLavaCone(origin, { x: -RAGNAROS_LAVA_RETALIATION_RANGE * 0.5, y: 0 }, angle)).toBe(false)
        expect(isPointInsideRagnarosLavaCone(origin, { x: RAGNAROS_LAVA_RETALIATION_RANGE * 2, y: 0 }, angle)).toBe(false)
    })

    it("builds cone polygon points from the origin", () => {
        const origin = { x: 5, y: 8 }
        const points = getRagnarosLavaConePoints(origin, 0, RAGNAROS_LAVA_RETALIATION_RANGE, undefined, 6)

        expect(points[0]).toEqual(origin)
        expect(points.length).toBeGreaterThan(2)
        expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true)
    })
})
