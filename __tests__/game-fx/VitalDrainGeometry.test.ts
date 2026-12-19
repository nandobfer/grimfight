import { expect, it } from "vitest"
import { VitalDrainGeometry } from "../../src/game/fx/VitalDrainGeometry"

it("rebuilds complete paths with forward tangents including overlaps and reversals", () => {
    const path = new VitalDrainGeometry(),
        buffer = path.points
    for (const [dx, dy] of [
        [0, 0],
        [0.01, -0.1],
        [500, 100],
        [-500, -100],
        [0, 200],
    ]) {
        path.update({ x: 0, y: 16 }, { x: dx, y: dy + 18 }, 333)
        expect(path.points).toBe(buffer)
        expect(buffer.slice(0, 2)).toEqual([0, 0])
        expect(buffer.at(-2)).toBeCloseTo(dx)
        expect(buffer.at(-1)).toBeCloseTo(dy)
        expect(buffer.length).toBeGreaterThan(4)
        for (let i = 0; i < buffer.length; i += 2) {
            const angle = path.sample(i / (buffer.length - 2))
            expect(Number.isFinite(angle)).toBe(true)
            expect(path.point.x).toBeCloseTo(buffer[i])
            expect(path.point.y).toBeCloseTo(buffer[i + 1])
            if (dx || dy) expect(Math.cos(angle) * dx + Math.sin(angle) * dy).toBeGreaterThan(0)
        }
    }
})
