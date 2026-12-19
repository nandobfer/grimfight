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
            expect(
                column(-4)
                    .slice(7, 14)
                    .some((c) => c[3] > 50 && c[3] < 245),
            ).toBe(true)
            return Math.max(...column(-24).map((c) => c[3]))
        })
        expect(wakes[0]).toBe(0)
        expect(Math.max(...wakes)).toBeGreaterThan(0)
        expect(wakes.at(-1)).toBeLessThan(Math.max(...wakes))
    } finally {
        random.mockRestore()
    }
})
