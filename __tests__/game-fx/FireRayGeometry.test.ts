import { expect, it } from "vitest"
import { FireRayGeometry, RAY_CORE } from "../../src/game/fx/FireRayGeometry"

it("joins every strip through reversals, short distances and coincident anchors", () => {
    const path = new FireRayGeometry()
    for (let i = 0; i < 8; i++)
        for (const distance of [0, 0.1, 22, RAY_CORE, RAY_CORE + 0.5, 800]) {
            const angle = (i * Math.PI) / 4
            const dx = Math.cos(angle) * distance,
                dy = Math.sin(angle) * distance
            for (const fraction of [0, 0.347, 1]) {
                path.update({ x: 0, y: 0 }, { x: dx, y: dy }, fraction)
                expect(path.endX).toBeCloseTo(dx * fraction)
                expect(path.endY).toBeCloseTo(dy * fraction - 18)
                expect(path.length * Math.cos(path.angle)).toBeCloseTo(dx * fraction)
                expect(path.length * Math.sin(path.angle)).toBeCloseTo(dy * fraction)
                if (distance * fraction === 0) expect(path.count).toBe(0)
                let covered = 0
                for (let j = 0; j < path.count; j++) {
                    expect(path.start(j)).toBeLessThanOrEqual(covered)
                    expect(path.end(j)).toBeGreaterThan(covered)
                    covered = path.end(j)
                }
                expect(covered).toBeCloseTo(distance * fraction)
            }
        }
})
