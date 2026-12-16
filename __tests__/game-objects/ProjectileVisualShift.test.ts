import { describe, expect, it } from "vitest"
import { PROJECTILE_VISUAL_CONVERGENCE_DISTANCE, visualShiftAt } from "../../src/game/objects/Projectile/ProjectileVisualShift"

describe("projectile launch offset (drawing only)", () => {
    const launch = { x: -21, y: -17 }

    it("starts at the launch offset and fades toward the body as the flight goes on", () => {
        expect(visualShiftAt(launch, 0)).toEqual(launch)
        expect(visualShiftAt(launch, -5)).toEqual(launch)
        const half = visualShiftAt(launch, PROJECTILE_VISUAL_CONVERGENCE_DISTANCE / 2)
        expect(half.x).toBeCloseTo(launch.x / 2, 9)
        expect(half.y).toBeCloseTo(launch.y / 2, 9)
        const later = visualShiftAt(launch, (PROJECTILE_VISUAL_CONVERGENCE_DISTANCE * 3) / 4)
        expect(Math.abs(later.y)).toBeLessThan(Math.abs(half.y))
    })

    it("is exactly zero from the convergence distance on, float residue included", () => {
        for (const traveled of [PROJECTILE_VISUAL_CONVERGENCE_DISTANCE, PROJECTILE_VISUAL_CONVERGENCE_DISTANCE - 1e-12, PROJECTILE_VISUAL_CONVERGENCE_DISTANCE * 5]) {
            expect(visualShiftAt(launch, traveled)).toEqual({ x: 0, y: 0 })
        }
        expect(visualShiftAt(launch, 3, 0)).toEqual({ x: 0, y: 0 })
    })
})
