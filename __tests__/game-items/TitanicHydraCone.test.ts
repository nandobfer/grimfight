import { expect, it } from "vitest"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"

const victim = { x: 300, y: 250 }
it("doubles the former sector area without widening the angle", () => {
    const cone = new TitanicHydraCone(victim, victim)
    expect(cone.halfAngle).toBe(Math.PI / 4)
    expect(cone.radius ** 2 / 80 ** 2).toBeCloseTo(2, 12)
})
function offset(origin: typeof victim, angle: number, distance: number) {
    return { x: origin.x + Math.cos(angle) * distance, y: origin.y + Math.sin(angle) * distance }
}

it.each([0, 45, 90, 135, 180, 225, 270, 315])("keeps the impact sector at %i° independent of attack range", degrees => {
    const angle = degrees * Math.PI / 180
    for (const range of [40, 300]) {
        const cone = new TitanicHydraCone(offset(victim, angle, -range), victim)
        const origin = offset(victim, angle, -TitanicHydraCone.inset)
        expect(cone.x).toBeCloseTo(origin.x)
        expect(cone.y).toBeCloseTo(origin.y)
        expect(cone.contains(victim)).toBe(true)
        expect(cone.contains(offset(origin, angle, -1))).toBe(false)
        expect(cone.contains(offset(origin, angle, cone.radius))).toBe(true)
        expect(cone.contains(offset(origin, angle, cone.radius + 0.01))).toBe(false)
        for (const side of [-1, 1]) {
            const edge = angle + side * cone.halfAngle
            expect(cone.contains(offset(origin, edge, cone.radius))).toBe(true)
            expect(cone.contains(offset(origin, edge + side * 0.001, cone.radius / 2))).toBe(false)
        }
    }
})

it("clamps the apex to the holder and falls back to facing at zero distance", () => {
    const near = new TitanicHydraCone(victim, offset(victim, 0, 1))
    expect(near).toMatchObject(victim)
    for (const facing of ["up", undefined] as const) {
        const cone = new TitanicHydraCone({ ...victim, facing }, victim)
        expect(cone.contains(victim)).toBe(true)
        const angle = facing ? -Math.PI / 2 : 0
        expect(cone.contains(offset(victim, angle, 5))).toBe(true)
        expect(cone.contains(offset(victim, angle, -5))).toBe(false)
    }
})
