import { it, expect } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { arrow } from "../../assets-src/fx/arrow/arrow.fx"

const SOLID_ALPHA = 180
it("keeps the quill, slim shaft and tapering broadhead stable, leaving only air behind the nock", async () => {
    expect(effects.filter((e) => e.id === arrow.id)).toEqual([arrow])
    expect(arrow.orientation).toBe("right")
    expect(arrow.clip.loop).toBe(true)
    const { rows, json } = await render(arrow)
    const { width, height, resolution: r, anchor } = arrow
    const wake = rows.map(({ rgba }) => {
        function column(x: number) {
            const px = Math.round((width * anchor.x + x) * r)
            return Array.from({ length: height * r }, (_, y) => rgba[(y * width * r + px) * 4 + 3])
        }
        const thickness = (x: number) => column(x).filter((a) => a >= SOLID_ALPHA).length
        expect(thickness(-20)).toBeGreaterThan(thickness(-8))
        expect(thickness(1)).toBeGreaterThan(thickness(5))
        for (let x = -21; x <= 6; x++) expect(column(x)[height * r * anchor.y]).toBeGreaterThan(SOLID_ALPHA)
        expect(thickness(9)).toBe(0)
        return Math.max(...column(-28))
    })
    expect(wake[0]).toBe(0)
    expect(Math.max(...wake)).toBeGreaterThan(0)
    expect(Math.max(...wake)).toBeLessThan(SOLID_ALPHA)
    expect(json.meta.uniqueFrames).toBe(arrow.clip.count)
})
