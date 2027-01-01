import { expect, it, vi } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { EffectVisualRegistry, natureVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { rakeBite } from "../../assets-src/fx/rake-bite/rake-bite.fx"

it("shows both red punctures at contact on the very first Rake frame", async () => {
    const { rows: [first] } = await render(rakeBite)
    expect(first.name).toBe(natureVisuals.bite.firstFrame)
    const { width, height, resolution } = rakeBite
    // Look for a solid red mark on each side of the bite, excluding stray sparks and fang tips.
    for (const side of [-1, 1]) {
        let red = 0
        for (let y = -3; y <= 5; y++) {
            for (let x = 7; x <= 15; x++) {
                const row = Math.floor((height / 2 + y) * resolution)
                const column = Math.floor((width / 2 + side * x) * resolution)
                const i = 4 * (row * width * resolution + column)
                const [r, g, b, a] = first.rgba.subarray(i, i + 4)
                if (a > 200 && r > 200 && g < 100 && b < 120) red++
            }
        }
        expect(red).toBeGreaterThan(10)
    }
})

it.each(Object.values(natureVisuals))(
    "exports one complete, deterministic $id clip",
    async (visual) => {
        expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
        const rigs = effects.filter((r) => r.id === visual.id)
        expect(rigs).toHaveLength(1)
        const [rig] = rigs
        expect(rig.anchor).toEqual({ x: visual === natureVisuals.bolt ? 0.7 : 0.5, y: 0.5 })
        expect(rig.clip.loop).toBe([natureVisuals.bolt, natureVisuals.fury, natureVisuals.grief].includes(visual))
        const random = vi.spyOn(Math, "random").mockImplementation(() => {
            throw Error("ambient RNG")
        })
        const runs = await Promise.all([render(rig), render(rig)]).finally(() => random.mockRestore())
        const width = rig.width * rig.resolution,
            height = rig.height * rig.resolution
        expect(runs[0].rows).toHaveLength(rig.clip.count)
        for (const [i, { rect, rgba }] of runs[0].rows.entries()) {
            expect(Buffer.from(rgba).equals(runs[1].rows[i].rgba)).toBe(true)
            expect(Math.min(rect.x, rect.y, width - rect.x - rect.width, height - rect.y - rect.height)).toBeGreaterThan(0)
            expect(rect.width * rect.height).toBeGreaterThan(0)
        }
    },
    20000,
)
