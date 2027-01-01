import { expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { lunar } from "../../assets-src/fx/parts/luna"
import { compose } from "../../scripts/fx-rig/compose"
import { checkAtlas, render } from "../../scripts/fx-rig/render"
import { cropRgba } from "../../scripts/fire-atlas/trim"

it("Eclipse: full frontal edge on contact, then twin glints travel from centre to tips", async () => {
    const rig = lunar("eclipse")
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    expect([rig.width, rig.height, rig.resolution, rig.orientation, rig.clip.count, rig.clip.fps]).toEqual([104, 104, 2, "right", 10, 24])
    const atlas = await render(rig)
    const pixels = atlas.rows[0].rgba
    for (let deg = -89; deg <= 89; deg++) {
        const a = (deg * Math.PI) / 180
        const alpha = (radius: number) =>
            pixels[4 * (Math.floor(104 + radius * Math.sin(a)) * 208 + Math.floor(104 + radius * Math.cos(a))) + 3]
        expect(Math.max(alpha(93), alpha(93.5), alpha(94)), `edge ${deg}`).toBeGreaterThan(15)
        expect(alpha(10)).toBeLessThan(12)
        expect(alpha(-60)).toBe(0)
    }
    const angles = atlas.rows.map(({ rgba }) => {
        const weight = [0, 0],
            sum = [0, 0]
        for (let i = 0; i < rgba.length; i += 4) {
            const x = ((i / 4) % 208) - 103.5,
                y = Math.floor(i / 832) - 103.5,
                k = Number(y > 0)
            const r = Math.hypot(x, y)
            if (r > 82 && r < 90 && rgba[i] > 248 && rgba[i + 1] > 248) {
                weight[k] += rgba[i + 3]
                sum[k] += rgba[i + 3] * Math.abs(Math.atan2(y, x))
            }
        }
        return sum.map((s, k) => s / weight[k])
    })
    for (const k of [0, 1]) {
        expect(angles[0][k]).toBeLessThan(0.1)
        for (let i = 1; i <= 6; i++) expect(angles[i][k]).toBeGreaterThan(angles[i - 1][k])
        expect(angles[6][k]).toBeGreaterThan(1.3)
    }
    await checkAtlas("public/assets/particles/rig/luna-eclipse", atlas)
})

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
        if (kind === "eclipse") {
            expect(energy.indexOf(Math.max(...energy))).toBe(3)
            for (let i = 4; i < energy.length; i++) expect(energy[i]).toBeLessThan(energy[i - 1])
        }
        expect(energy[0]).toBeGreaterThan(energy.at(-1)!)
        expect(Math.max(...energy)).toBeGreaterThan(energy[0])
    }
})
