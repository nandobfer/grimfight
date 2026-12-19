import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { antonioVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each(Object.values(antonioVisuals))("renders the complete deterministic $id clip", async (visual) => {
    const rig = effects.find((e) => e.id === visual.id)!
    expect(rig.orientation).toBe(visual === antonioVisuals.antling ? "right" : "radial")
    expect(rig.clip.loop).toBe(visual !== antonioVisuals.hatch)
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    const { rows, json } = await render(rig),
        again = await render(rig)
    expect(json.animations.play).toHaveLength(rig.clip.count)
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    rows.forEach(({ rect, rgba }, i) => {
        expect(rgba.equals(again.rows[i].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
    })
    const difference = (a: Buffer, b: Buffer) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0)
    const motion = rows.slice(1).map((r, i) => difference(rows[i].rgba, r.rgba))
    expect(Math.max(...motion)).toBeGreaterThan(0)
    if (rig.clip.loop) expect(difference(rows[0].rgba, rows.at(-1)!.rgba)).toBeLessThanOrEqual(Math.max(...motion) * 1.5)
})
