import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { stormBounds } from "../../src/game/fx/IceCombatGeometry"

it.each(["iceshard", "coldhit", "frozen", "blizzard"])("preserves the readable silhouette of %s", async (id) => {
    const rig = effects.find((e) => e.id === id)!
    const { rows } = await render(rig)
    const w = rig.width * rig.resolution
    const alpha = (frame: number, x: number, y: number) =>
        rows[frame].rgba[
            4 *
                (Math.round((rig.height * rig.anchor.y + y) * rig.resolution) * w +
                    Math.round((rig.width * rig.anchor.x + x) * rig.resolution)) +
                3
        ]
    const last = rows.length - 1
    if (id === "coldhit") {
        expect(alpha(0, 0, 0)).toBeGreaterThan(200)
        expect(alpha(last, 0, 0)).toBeLessThan(40)
    }
    if (id === "frozen") {
        expect(alpha(last, 0, 0)).toBeLessThan(110)
        for (const x of [-14, 14]) expect(alpha(last, x, 4)).toBeGreaterThan(160)
    }
    if (id === "iceshard")
        for (let i = 0; i < rows.length; i++) {
            expect(alpha(i, 12, 0)).toBeGreaterThan(150)
            expect(alpha(i, 12, 3)).toBeLessThan(alpha(i, 0, 3))
        }
    if (id === "blizzard") {
        const half = stormBounds(1).width / 2
        for (let i = 0; i < rows.length; i++)
            for (const side of [-half, half])
                for (const d of [-half + 4, 0, half - 4]) {
                    expect(alpha(i, side, d)).toBeGreaterThan(90)
                    expect(alpha(i, d, side)).toBeGreaterThan(90)
                }
    }
    if (rig.clip.loop) {
        const deltas = rows.map(({ rgba }, i) => {
            const next = rows[(i + 1) % rows.length].rgba
            let sum = 0
            for (let j = 3; j < rgba.length; j += 4) sum += Math.abs(next[j] - rgba[j])
            return sum
        })
        expect(Math.min(...deltas)).toBeGreaterThan(0)
        expect(deltas[last]).toBeLessThan(2 * Math.max(...deltas.slice(0, last)))
    }
})
