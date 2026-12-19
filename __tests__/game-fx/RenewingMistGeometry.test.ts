import { expect, it } from "vitest"
import { RenewingMistGeometry } from "../../src/game/fx/RenewingMistGeometry"

it.each([
    [40, 0],
    [0, -30],
    [-52, 18],
    [0.01, 0.02],
    [0, 0],
])("connects moving endpoints with monotonic flow (%s,%s)", (dx, dy) => {
    const path = new RenewingMistGeometry(),
        p = { x: 0, y: 0 }
    for (const time of [0, 401, 908]) {
        const x = 12 + time,
            y = 30 - time
        path.update({ x, y }, { x: x + dx, y: y + dy }, time)
        for (const strand of [-1, 0, 1]) {
            for (let i = 0; i <= 24; i++) {
                path.sample(p, i / 24, strand)
                expect((p.x - x) * dx + (p.y - y + 18) * dy).toBeCloseTo(((dx * dx + dy * dy) * i) / 24, 7)
                if (i === 0 || i === 24) {
                    expect(p.x).toBeCloseTo(x + (dx * i) / 24)
                    expect(p.y).toBeCloseTo(y - 18 + (dy * i) / 24)
                }
            }
        }
    }
})
