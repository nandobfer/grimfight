import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { antonioVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { antonioHatch } from "../../assets-src/fx/antonio-hatch/antonio-hatch.fx"

it("shows the hatchling rising above the shell before it fades", async () => {
    const { rows } = await render(antonioHatch)
    const { rows: empty } = await render({ ...antonioHatch, layers: antonioHatch.layers.filter((l) => l.id !== "hatchling") })
    const center = antonioHatch.height * antonioHatch.resolution / 2
    const stride = antonioHatch.width * antonioHatch.resolution * 4
    const rise = rows.map(({ rgba }, i) => {
        const y = rgba.findIndex((alpha, j) => j % 4 === 3 && alpha - empty[i].rgba[j] > 128)
        return y < 0 ? 0 : center - Math.floor(y / stride)
    })
    expect(rise[0]).toBe(0)
    expect(Math.max(...rise)).toBeGreaterThan(center / 2)
    expect(rise.at(-1)).toBe(0)
})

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
