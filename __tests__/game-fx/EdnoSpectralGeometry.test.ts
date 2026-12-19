import { expect, it } from "vitest"
import { spectralContact } from "../../src/game/fx/EdnoSpectralGeometry"
import {
    EDNO_SHIELD_BULGE as bow,
    EDNO_SHIELD_WIDTH,
    EDNO_SHIELD_STACK_OFFSET as gap,
    EDNO_DIE_FACES,
} from "../../src/game/creature/classes/EdnoAegis"

it.each([0, Math.PI / 2, Math.PI, -Math.PI / 2])("projects oblique, tied and corner hits at %f", (angle) => {
    const c = Math.cos(angle),
        s = Math.sin(angle),
        span = EDNO_SHIELD_WIDTH / 2
    const point = (x: number, y: number) => ({ x: c * x - s * y, y: s * x + c * y })
    const centers = Array.from({ length: EDNO_DIE_FACES }, (_, i) => point(i * gap, 0))
    for (const [i, center] of centers.entries()) {
        for (const t of [-1, -0.5, 0, 0.5, 1]) {
            const local = point(bow * (0.5 - t * t), span * t)
            const expected = { x: center.x + local.x, y: center.y + local.y }
            const hit = spectralContact(centers, angle, expected, point(-1, 1))
            expect(hit.index).toBe(i)
            expect(hit.x).toBeCloseTo(expected.x)
            expect(hit.y).toBeCloseTo(expected.y)
            expect(hit.angle).toBeCloseTo(angle + Math.atan((2 * bow * t) / span))
        }
    }
    const tie = point((bow + gap) / 2, 0)
    expect(spectralContact(centers, angle, tie, point(-1, 0)).index).toBe(1)
    expect(spectralContact(centers, angle, tie, point(1, 0)).index).toBe(0)
    const tip = spectralContact(centers, angle, point(-bow, span + 10))
    expect(tip.x).toBeCloseTo(point(-bow / 2, span).x)
    expect(tip.y).toBeCloseTo(point(-bow / 2, span).y)
})
