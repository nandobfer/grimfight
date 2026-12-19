import { expect, it } from "vitest"
import { darkCleave } from "../../assets-src/fx/dark-cleave/dark-cleave.fx"
import { render } from "../../scripts/fx-rig/render"

it("keeps the crescent facing right with a continuous edge, dark core and periodic wake", async () => {
    const { rows, json, rgba } = await render(darkCleave)
    const again = await render(darkCleave)
    expect(again.json).toEqual(json)
    expect(again.rgba.equals(rgba)).toBe(true)
    expect(darkCleave.orientation).toBe("right")
    expect(json.meta.anchor).toEqual({ x: 35 / 64, y: 0.5 })
    expect(json.clips.play).toMatchObject({ count: 16, fps: 30, loop: true })
    const scale = json.meta.resolution
    const changes = rows.map(({ name, rect, rgba: pixels }, index) => {
        const { w, h } = json.frames[name].sourceSize
        expect([w, h]).toEqual([64 * scale, 80 * scale])
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        const previous = rows.at(index - 1)!.rgba
        let dark = 0,
            wake = 0,
            change = 0
        const lit = new Set<number>()
        for (let i = 0; i < pixels.length; i += 4) {
            const x = ((i / 4) % w) / scale - 35,
                y = Math.floor(i / 4 / w) / scale - 40
            if (pixels[i + 3] > 180 && pixels[i] > 200 && pixels[i + 2] > 210 && x > 10 - (y * y) / 51.2 - 2) lit.add(y)
            if (pixels[i + 3] > 200 && pixels[i] < 80 && x >= -6 && x < 6) dark++
            if (x < -15) {
                wake += pixels[i + 3]
                change += Math.abs(previous[i + 3] - pixels[i + 3])
            }
        }
        expect(lit.size).toBeGreaterThan(55 * scale)
        expect(dark).toBeGreaterThan(100 * scale * scale)
        expect(wake).toBeGreaterThan(0)
        return change
    })
    expect(Math.min(...changes)).toBeGreaterThan(0)
    expect(changes[0]).toBeLessThan(2 * Math.max(...changes.slice(1)))
})
