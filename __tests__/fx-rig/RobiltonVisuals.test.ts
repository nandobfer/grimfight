import { it, expect } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { robiltonVisuals as family, EffectVisualRegistry } from "../../src/game/fx/visual/EffectVisualRegistry"
import { inventory, runtimeRgba } from "../../docs/evidence/gri-107/inventory.json"

it.each(Object.values(family))("$id: deterministic export, coherent timing, readable silhouette", async (visual) => {
    const entries = effects.filter((r) => r.id === visual.id)
    expect(entries).toHaveLength(1)
    expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
    const [rig] = entries
    const a = await render(rig),
        b = await render(rig)
    expect(a.json).toEqual(b.json)
    expect(a.rgba.equals(b.rgba)).toBe(true)
    expect(inventory[rig.id as keyof typeof inventory].rgba).toBe(a.rgba.length)
    expect(rig.orientation).toBe([family.arrow, family.trail].includes(visual) ? "right" : "radial")
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    const diffs = a.rows.map(({ rgba, rect }, i) => {
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        const next = a.rows[(i + 1) % a.rows.length].rgba
        return rgba.reduce((sum, v, j) => sum + Math.abs(v - next[j]), 0)
    })
    if (rig.clip.loop) {
        expect(Math.min(...diffs)).toBeGreaterThan(0)
        expect(diffs.at(-1)!).toBeLessThanOrEqual(2 * Math.max(...diffs.slice(0, -1)))
    }
    const { rgba, rect } = a.rows[0],
        center = 4 * ((w * h) / 2 + w * rig.anchor.x)
    if (visual === family.hole) {
        expect(rgba[center]).toBeLessThan(20)
        expect(rgba[center + 3]).toBe(255)
        expect(rgba[center + 4 * 22]).toBeGreaterThan(155)
    }
    if (visual === family.arrow) expect(w * rig.anchor.x - rect.x).toBeGreaterThan(w * 0.55)
    if (visual === family.explosion) {
        expect(rect.width).toBeGreaterThan(0.9 * w)
        expect(rgba[center]).toBeGreaterThan(240)
        expect(rig.clip.count / rig.clip.fps).toBeCloseTo(0.32)
    }
})
it("accounts for every page", () => expect(Object.values(inventory).reduce((sum, n) => sum + n.rgba, 0)).toBe(runtimeRgba))
