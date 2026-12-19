import { expect, it, vi } from "vitest"
import { soulKnife } from "../../assets-src/fx/soul-knife/soul-knife.fx"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"

const SOLID = 180
it("exports a stable right-facing blade with a translucent core and a periodic wake", async () => {
    expect(effects.filter((e) => e.id === soulKnife.id)).toEqual([soulKnife])
    expect(soulKnife.orientation).toBe("right")
    expect(soulKnife.clip.loop).toBe(true)
    const random = vi.spyOn(Math, "random")
    try {
        const { rows, json } = await render(soulKnife)
        const again = await render(soulKnife)
        expect(random).not.toHaveBeenCalled()
        expect(json.meta.uniqueFrames).toBe(soulKnife.clip.count)
        const { width, height, anchor, resolution: r } = soulKnife
        const wakes = rows.map(({ rgba }, i) => {
            expect(rgba.equals(again.rows[i].rgba)).toBe(true)
            const column = (x: number) =>
                Array.from({ length: height * r }, (_, y) => {
                    const at = (y * width * r + (width * anchor.x + x) * r) * 4
                    return rgba.subarray(at, at + 4)
                })
            const thickness = (x: number) => column(x).filter((c) => c[3] >= SOLID).length
            expect(thickness(-5)).toBeGreaterThan(thickness(5))
            expect(thickness(5)).toBeGreaterThan(thickness(10))
            expect(thickness(10)).toBeGreaterThan(0)
            expect(thickness(13)).toBe(0)
            expect(column(-4).some((c) => c[1] > 190 && c[3] >= SOLID)).toBe(true)
            return Math.max(...column(-24).map((c) => c[3]))
        })
        expect(wakes[0]).toBe(0)
        expect(Math.max(...wakes)).toBeGreaterThan(0)
        expect(wakes.at(-1)).toBeLessThan(Math.max(...wakes))
    } finally {
        random.mockRestore()
    }
})

it("keeps the interior of the pulsing core translucent independently of the halo and edge", async () => {
    const { width, height, anchor, resolution } = soulKnife
    const { rows } = await render({ ...soulKnife, layers: soulKnife.layers.filter(layer => layer.id === "core") })
    const y = Math.floor(height * anchor.y * resolution) - 1
    for (const x of [-6, -5, -4]) {
        const column = Math.floor((width * anchor.x + x) * resolution)
        const offset = (y * width * resolution + column) * 4 + 3
        const alpha = rows.map(({ rgba }) => rgba[offset])
        expect(Math.min(...alpha)).toBeGreaterThan(0)
        expect(Math.max(...alpha)).toBeLessThan(255)
        expect(Math.min(...alpha)).toBeLessThan(Math.max(...alpha))
    }
})
