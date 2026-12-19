import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { checkAtlas, render } from "../../scripts/fx-rig/render"

it.each(["froststrike", "froststrike-wide", "icespike"])(
    "reproduces %s and its silhouette in world space",
    async (id) => {
        const rig = effects.find((e) => e.id === id)!
        const atlas = await render(rig)
        await checkAtlas(`public/assets/particles/rig/${id}`, atlas)
        expect(atlas.json.meta.anchor).toEqual({ x: 0.5, y: 0.5 })
        const width = rig.width * rig.resolution
        const pixels = atlas.rows.map(({ rgba }) => {
            const points: [number, number][] = []
            for (let j = 3; j < rgba.length; j += 4) {
                if (rgba[j] < 32) continue
                const i = (j - 3) / 4
                points.push([(i % width) + 0.5 - width / 2, Math.floor(i / width) + 0.5 - width / 2])
            }
            return points
        })
        const peak = Math.max(...pixels.map((p) => p.length))
        expect(pixels.at(-1)!.length).toBeLessThan(peak / 3)
        if (id === "icespike") {
            const tip = (i: number) => Math.max(...pixels[i].map(([x]) => x))
            expect(tip(3)).toBeGreaterThan(width * 0.4)
            expect(tip(3)).toBeGreaterThan(tip(0))
            return
        }
        const wide = id === "froststrike-wide"
        // GRI-90: project alpha into the target and the body just inside the right edge.
        for (const angle of [0, Math.PI / 4, Math.PI / 2, -0.51777]) {
            const scale = wide ? 1.4 : 0.5
            const touches = (cx: number, cy: number) =>
                pixels.some((frame) =>
                    frame.some(([x, y]) => {
                        const dx = scale * (x * Math.cos(angle) - y * Math.sin(angle))
                        const dy = scale * (x * Math.sin(angle) + y * Math.cos(angle))
                        return Math.abs(dx - cx) < 32 && Math.abs(dy - cy) < 32
                    })
                )
            expect(touches(0, 0)).toBe(true)
            if (wide && angle === Math.PI / 4) expect(touches(163, -30)).toBe(true)
        }
        // The counter-sweep crosses the upper-left quadrant only on the wide variant.
        const upperLeft = pixels[3].filter(([x, y]) => {
            const index = (y + width / 2 - 0.5) * width + x + width / 2 - 0.5
            return x < -22 && y < -8 && atlas.rows[3].rgba[index * 4 + 3] >= 200
        }).length
        expect(upperLeft > 80).toBe(wide)
    },
    15000
)
