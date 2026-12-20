import { expect, it } from "vitest"
import { actionBox } from "../../src/game/systems/Adventure/AdventureTouchLayout"
import { hudLayout } from "../../src/game/systems/Adventure/AdventureHudLayout"

it.each([
    [320, 568],
    [390, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [960, 540],
])("anchors within %i × %i", (w, h) => {
    const l = hudLayout(w, h, true),
        obstacles = [l.map, l.hero, l.boss, { x: w - 84, y: 51, width: 72, height: 72 }]
    for (const scale of [1, 1.25])
        for (const x of [w / 2, w - 1])
            for (const y of [2, h / 2, h - 1]) {
                const css = { width: w / scale, height: h / scale }
                const r = actionBox(w, h, { x, y }, l.aim.width / 2, obstacles, css)
                expect(r.width / scale).toBeGreaterThanOrEqual(44)
                expect(r.height / scale).toBeGreaterThanOrEqual(44)
                expect(r.x >= 0 && r.y >= 0 && r.x + r.width <= w && r.y + r.height <= h).toBe(true)
                for (const b of obstacles)
                    expect(r.x + r.width <= b.x || r.y + r.height <= b.y || r.x >= b.x + b.width || r.y >= b.y + b.height).toBe(true)
                expect(actionBox(w, h, { x, y }, l.aim.width / 2, obstacles, css, r)).toBe(r)
            }
})
