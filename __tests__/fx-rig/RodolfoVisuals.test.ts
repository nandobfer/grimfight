import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { compose } from "../../scripts/fx-rig/compose"
import { rodolfoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { inventory } from "../../docs/evidence/gri-107/inventory.json"

const family = effects.filter((e) => e.id.startsWith("rodolfo-"))
it("registers all seven independent compositions", () => {
    expect(family).toHaveLength(7)
    expect(family.map((e) => e.id)).toEqual(Object.values(rodolfoVisuals).map((v) => v.id))
    const [basic, large] = family
    expect(large.layers.map((l) => l.id)).not.toEqual(basic.layers.map((l) => l.id))
})
it.each(family)("exports deterministic, unclipped $id frames", async (rig) => {
    const atlas = await render(rig)
    expect(atlas.rgba.length).toBe(inventory[rig.id as keyof typeof inventory].rgba)
    expect(atlas.rows.map((r) => r.name)).toEqual(atlas.json.animations.play)
    expect(new Set(atlas.rows.map((r) => r.hash)).size).toBe(rig.clip.count)
    expect(atlas.json.meta.anchor).toEqual(rig.anchor)
    expect(atlas.json.meta.resolution).toBe(rig.resolution)
    for (let i = 0; i < rig.clip.count; i++) expect(compose(rig, i)).toBe(compose(rig, i))
    if (rig.clip.loop) {
        const diff = atlas.rows.map(({ rgba }, i) => {
            const next = atlas.rows[(i + 1) % atlas.rows.length].rgba
            return rgba.reduce((sum, v, k) => sum + Math.abs(v - next[k]), 0)
        })
        expect(diff.at(-1)).toBeLessThan(Math.max(...diff.slice(0, -1)) * 1.5)
    }
})
