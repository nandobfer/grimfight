import { describe, expect, it } from "vitest"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_RADIUS } from "../../src/game/creature/classes/SauloPoisonGas"
import {
    SAULO_GAS_ATLAS_SPAN,
    SAULO_POISON_GAS_DEPTH,
    gasAtlasScale,
    gasFrameIndex,
    gasFrontPlacement,
    gasVisualRotation,
} from "../../src/game/fx/SauloPoisonGasGeometry"

describe("Saulo poison gas visual geometry", () => {
    it('draws above the last row touched by the inclusive field and below the next', () => {
        const grid = {top: 20, cellH: 50, rows: 5}
        const boundary = grid.top + 3 * grid.cellH - SAULO_GAS_RADIUS
        for (const [y, expected] of [[-SAULO_GAS_RADIUS, 0], [grid.top - SAULO_GAS_RADIUS, 0], [boundary - .01, 2], [boundary, 3], [boundary + .01, 3], [300, 4]]) {
            const pose = gasFrontPlacement(1, y, grid)
            expect(pose.depth).toBe(expected + .5)
            expect(pose.height).toBeGreaterThan(0)
            expect(pose.alpha).toBeLessThan(1)
            expect(pose).toEqual(gasFrontPlacement(1, y, grid))
        }
    })
    it("derives the frame from the logical age and clamps at expiration", () => {
        const frames = 20
        expect(gasFrameIndex(0, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(0)
        expect(gasFrameIndex(-10, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(0)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS - 0.001, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        expect(gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS * 2, SAULO_GAS_CLOUD_DURATION_MS, frames)).toBe(frames - 1)
        const halfway = gasFrameIndex(SAULO_GAS_CLOUD_DURATION_MS / 2, SAULO_GAS_CLOUD_DURATION_MS, frames)
        expect(halfway).toBe(Math.floor(frames / 2))
        expect(gasFrameIndex(100, 0, frames)).toBe(0)
    })

    it("scales from atlas resolution, not from a trimmed frame width", () => {
        expect(gasAtlasScale({ logical: { w: SAULO_GAS_ATLAS_SPAN, h: SAULO_GAS_ATLAS_SPAN }, resolution: 1 })).toBe(1)
        expect(gasAtlasScale({ logical: { w: SAULO_GAS_ATLAS_SPAN, h: SAULO_GAS_ATLAS_SPAN }, resolution: 2 })).toBeCloseTo(0.5)
        expect(gasAtlasScale({ logical: { w: 20, h: 12 }, resolution: 2 })).toBeCloseTo(0.5)
        expect(SAULO_GAS_ATLAS_SPAN).toBeGreaterThanOrEqual(SAULO_GAS_RADIUS * 2)
    })

    it("keeps the visual orientation deterministic and inside one turn", () => {
        const a = gasVisualRotation(3, 100, 80)
        const b = gasVisualRotation(3, 100, 80)
        const c = gasVisualRotation(4, 100, 80)
        expect(a).toBe(b)
        expect(a).not.toBe(c)
        for (const value of [a, c, gasVisualRotation(0, -10, -30)]) {
            expect(Number.isFinite(value)).toBe(true)
            expect(value).toBeGreaterThanOrEqual(0)
            expect(value).toBeLessThan(2 * Math.PI)
        }
    })

    it("keeps the gas above the arena floor and atmosphere and below every combatant row", () => {
        expect(SAULO_POISON_GAS_DEPTH).toBeGreaterThan(-1.8)
        expect(SAULO_POISON_GAS_DEPTH).toBeLessThan(0)
    })
})
