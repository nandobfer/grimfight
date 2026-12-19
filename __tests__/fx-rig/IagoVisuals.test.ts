import { expect, it } from "vitest"
import { whirlwind } from "../../assets-src/fx/iago-whirlwind/iago-whirlwind.fx"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { iagoWhirlwindVisual as visual } from "../../src/game/fx/visual/EffectVisualRegistry"

it("exports a stable upright funnel at the combat center through the loop seam", async () => {
    expect(effects.filter((e) => e.id === visual.id)).toEqual([whirlwind])
    expect(visual.textureKey).toBe(`fx-${whirlwind.id}`)
    expect(visual.purpose).toBe("storm")
    expect(whirlwind.anchor).toEqual({ x: 0.5, y: 0.5 })
    expect(whirlwind.clip.loop).toBe(true)
    expect(whirlwind.clip.count / whirlwind.clip.fps).toBeCloseTo(Math.PI / 10, 6)
    const a = await render(whirlwind),
        b = await render(whirlwind)
    expect(a.json).toEqual(b.json)
    expect(a.rgba.equals(b.rgba)).toBe(true)
    expect(a.json.meta.uniqueFrames).toBe(whirlwind.clip.count)
    const { width, height, resolution } = whirlwind
    const deltas = a.rows.map(({ rgba, rect }, i) => {
        expect(Math.min(rect.x, rect.y, width * resolution - rect.x - rect.width, height * resolution - rect.y - rect.height)).toBeGreaterThan(0)
        const extents = [0, 0, 0]
        let highlights = 0,
            shadows = 0
        for (let p = 0; p < rgba.length; p += 4) {
            if (rgba[p + 3] < 160) continue
            const x = (((p / 4) % (width * resolution)) + 0.5) / resolution - width / 2
            const y = Math.floor(p / 4 / (width * resolution)) / resolution - height / 2
            const band = y < -9 ? 0 : y > 13 ? 2 : 1
            extents[band] = Math.max(extents[band], Math.abs(x))
            if (rgba[p] > 220) highlights++
            if (rgba[p] < 80) shadows++
        }
        expect(Math.max(...extents)).toBeLessThanOrEqual(27)
        expect(extents[0]).toBeGreaterThan(22)
        expect(extents[1]).toBeGreaterThan(extents[2])
        expect(extents[2]).toBeGreaterThan(7)
        expect(Math.min(highlights, shadows)).toBeGreaterThan(100)
        const next = a.rows[(i + 1) % a.rows.length].rgba
        return rgba.reduce((sum: number, v: number, j: number) => sum + Math.abs(v - next[j]), 0)
    })
    expect(deltas.at(-1)!).toBeLessThan(2 * Math.max(...deltas.slice(0, -1)))
})
