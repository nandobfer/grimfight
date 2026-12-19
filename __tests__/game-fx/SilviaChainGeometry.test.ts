import { it, expect } from "vitest"
import { LINK_PITCH, SilviaChainGeometry } from "../../src/game/fx/SilviaChainGeometry"
import { getSilviaChainPoint, SILVIA_HAND_OFFSETS } from "../../src/game/creature/classes/SilviaChains"

it.each(Object.keys(SILVIA_HAND_OFFSETS) as (keyof typeof SILVIA_HAND_OFFSETS)[])(
    "follows both %s curves, with constant pitch",
    (facing) => {
        const path = new SilviaChainGeometry()
        for (const side of [-1, 1] as const)
            for (const progress of [0, 0.37, 1]) {
                const hand = SILVIA_HAND_OFFSETS[facing][side],
                    target = { x: 210 * progress, y: 170 }
                path.update(hand, target, progress, side * 45)
                path.sample(0)
                expect([path.px, path.py]).toEqual([hand.x, hand.y])
                path.sample(path.length)
                const expected = getSilviaChainPoint(hand, target, progress, side * 45)
                expect(path.px).toBeCloseTo(expected.x)
                expect(path.py).toBeCloseTo(expected.y)
                expect(path.count).toBe(Math.floor(path.length / LINK_PITCH))
                if (progress === 1) {
                    path.sample(path.length / 2)
                    const mid = getSilviaChainPoint(hand, target, 0.5, side * 45)
                    expect(path.px).toBeCloseTo(mid.x)
                    expect(path.py).toBeCloseTo(mid.y)
                }
                for (let i = 1; i <= path.count; i++) {
                    path.sample((i - 1) * LINK_PITCH)
                    const { px, py, angle } = path
                    path.sample(i * LINK_PITCH)
                    expect(Math.hypot(path.px - px, path.py - py)).toBeCloseTo(LINK_PITCH, 1)
                    expect(Math.cos(angle - Math.atan2(path.py - py, path.px - px))).toBeGreaterThan(0.99)
                }
            }
    },
)

it("handles a coincident point and sub-link lengths", () => {
    const path = new SilviaChainGeometry()
    for (const x of [0, 1]) {
        path.update({ x: 0, y: 0 }, { x, y: 0 }, 1, 0)
        path.sample(path.length)
        expect([path.count, path.px, path.py, path.angle]).toEqual([0, x, 0, 0])
    }
})
