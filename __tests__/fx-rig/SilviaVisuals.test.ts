import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { silviaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each(Object.values(silviaVisuals))("reproduces $id with clear edges and a fixed pivot", async (visual) => {
    const matching = effects.filter((rig) => rig.id === visual.id)
    expect(matching).toHaveLength(1)
    const [rig] = matching
    expect(rig.orientation).toBe(visual === silviaVisuals.contact ? "radial" : "right")
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    const repeat = await render(rig)
    expect(atlas.rgba.equals(repeat.rgba)).toBe(true)
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    for (const { rect } of atlas.rows) {
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
    }
    expect(atlas.rows[0].rgba.equals(atlas.rows.at(-1)!.rgba)).toBe(false)
    if (visual === silviaVisuals.link) {
        expect(atlas.rows).toHaveLength(2)
        expect(atlas.rows[0].rgba[((w * h) / 2 + w / 2) * 4 + 3]).toBe(0)
        expect(atlas.rows[0].rect.height).toBeGreaterThan(atlas.rows[1].rect.height)
    }
})
