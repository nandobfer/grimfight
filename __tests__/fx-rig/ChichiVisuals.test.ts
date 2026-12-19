import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { chichiVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import inventory from "../../docs/evidence/gri-107/inventory.json"

it("exports each registered effect once and accounts for every page", () => {
    expect(effects.map((e) => e.id)).toEqual(Object.keys(inventory.inventory))
    expect(new Set(Object.values(chichiVisuals).map((v) => v.textureKey)).size).toBe(7)
})

it.each(Object.values(chichiVisuals))("$id has deterministic layers, timing and unclipped pixels", async (visual) => {
    const rig = effects.find((e) => e.id === visual.id)!
    expect(visual.textureKey).toBe(`fx-${rig.id}`)
    const a = await render(rig),
        b = await render(rig)
    expect(a.json).toEqual(b.json)
    expect(a.rgba.equals(b.rgba)).toBe(true)
    expect(a.json.meta.uniqueFrames).toBe(rig.clip.count)
    expect(rig.resolution).toBe(2)
    expect(rig.clip.loop).toBe(["source", "receiver", "flight", "flow"].includes(visual.purpose))
    if (visual === chichiVisuals.razor) {
        expect(rig.orientation).toBe("right")
        for (const { rgba, rect } of a.rows) {
            const x = rig.width * rig.resolution * rig.anchor.x
            expect(x - rect.x).toBeGreaterThan(rect.width / 2)
            expect(rgba[(rig.width * rig.resolution * rig.height + x) * 4 + 3]).toBeGreaterThan(230)
        }
    }
    if (rig.id.startsWith("renewing-mist")) {
        const differences = a.rows.map(({ rgba }, i) => {
            const next = a.rows[(i + 1) % a.rows.length].rgba
            return rgba.reduce((sum, v, j) => sum + Math.abs(v - next[j]), 0)
        })
        expect(differences.at(-1)!).toBeLessThanOrEqual(2 * Math.max(...differences.slice(0, -1)))
    }
})

it("converges on arrival and opens the center on departure", async () => {
    const [a, b] = await Promise.all(
        [chichiVisuals.arrival, chichiVisuals.departure].map((v) => render(effects.find((e) => e.id === v.id)!)),
    )
    const center = (w: number) => 4 * ((w * w) / 2 + w / 2) + 3
    expect(a.rows[2].rgba[center(a.json.meta.logical.w * 2)]).toBeGreaterThan(b.rows[2].rgba[center(b.json.meta.logical.w * 2)])
})
