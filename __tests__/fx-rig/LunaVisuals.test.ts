import { expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { lunar } from "../../assets-src/fx/parts/luna"
import { compose } from "../../scripts/fx-rig/compose"
import { render } from "../../scripts/fx-rig/render"
import { cropRgba } from "../../scripts/fire-atlas/trim"

const kinds = ["eclipse", "shield", "blessing", "impact", "arcane", "arrow", "orb", "trail"]
it.each(kinds)("ships the complete %s clip", (kind) => {
    const rig = lunar(kind)
    const atlas = JSON.parse(readFileSync(`public/assets/particles/rig/${rig.id}.json`, "utf8"))
    expect(atlas.meta.anchor).toEqual(rig.anchor)
    expect(atlas.animations.play).toHaveLength(rig.clip.count)
    expect(atlas.clips.play.loop).toBe(rig.clip.loop)
})

it.each(kinds)("%s: deterministic variation, exact packed pixels and continuous animation", async (kind) => {
    const rig = lunar(kind),
        other = { ...rig, seed: rig.seed + 1 }
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
        throw Error("ambient RNG")
    })
    try {
        const svg = compose(rig, 3)
        for (const k of kinds.slice().reverse()) compose(lunar(k), 0)
        expect(compose(rig, 3)).toBe(svg)
        expect(compose(other, 3)).not.toBe(svg)
    } finally {
        random.mockRestore()
    }
    const { rows, json, rgba, raw } = await render(rig)
    expect((await render(other)).rows[3].rgba.equals(rows[3].rgba)).toBe(false)
    const energy = rows.map(({ name, rgba: pixels, rect }) => {
        const { frame, sourceSize } = json.frames[name]
        expect(
            Buffer.from(cropRgba(rgba, raw.width, { ...rect, x: frame.x, y: frame.y })).equals(cropRgba(pixels, sourceSize.w, rect)),
        ).toBe(true)
        let sum = 0
        for (let i = 3; i < pixels.length; i += 4) sum += pixels[i]
        return sum
    })
    if (rig.clip.loop) {
        const diff = rows.map((r, i) => r.rgba.reduce((s, v, j) => s + Math.abs(v - rows[(i + 1) % rows.length].rgba[j]), 0))
        expect(Math.min(...diff)).toBeGreaterThan(0)
        expect(diff.at(-1)!).toBeLessThan((2 * diff.reduce((a, b) => a + b)) / diff.length)
    } else {
        expect(energy[0]).toBeGreaterThan(energy.at(-1)!)
        expect(Math.max(...energy)).toBeGreaterThan(energy[0])
    }
})
