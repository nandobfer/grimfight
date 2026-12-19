import { expect, it } from "vitest"
import { darkSlash } from "../../assets-src/fx/dark-slash/dark-slash.fx"
import { magicCircle } from "../../assets-src/fx/magic-circle/magic-circle.fx"
import { render } from "../../scripts/fx-rig/render"
import { clips } from "../../docs/evidence/gri-118/before-canvas-controlled.json"

const BRIGHT = 190
const CLEAR_RADIUS = 14
const MIN_EDGE_PIXELS = 150

it.each([
    [darkSlash, clips.dark_slash, 0.75],
    [magicCircle, clips.magic_circle2, 0.5],
] as const)("renders a deterministic $id with the original timing and pivot", async (rig, legacy, y) => {
    const { rows, json, rgba } = await render(rig)
    const again = await render(rig)
    expect(again.json).toEqual(json)
    expect(rgba.equals(again.rgba)).toBe(true)
    expect(json.clips.play).toMatchObject({ count: legacy.frames.length, fps: legacy.fps, loop: false })
    expect(json.meta.anchor).toEqual({ x: 0.5, y })
    const size = 192 * rig.resolution
    const samples = rows.map(({ name, rect, rgba: pixels }) => {
        expect(json.frames[name].sourceSize).toEqual({ w: size, h: size })
        expect(Math.min(rect.x, rect.y, size - rect.x - rect.width, size - rect.y - rect.height)).toBeGreaterThan(0)
        let total = 0,
            bright = 0,
            center = 0,
            weightedY = 0
        for (let i = 0; i < pixels.length; i += 4) {
            const alpha = pixels[i + 3],
                x = (i / 4) % size,
                row = Math.floor(i / 4 / size)
            total += alpha
            weightedY += alpha * row
            if (alpha > BRIGHT && pixels[i] > BRIGHT) bright++
            if (Math.hypot(x - size / 2, row - size / 2) < CLEAR_RADIUS) center += alpha
        }
        expect(total).toBeGreaterThan(0)
        return { total, bright, center, y: weightedY / total, width: rect.width }
    })
    const first = samples[0],
        last = samples.at(-1)!
    expect(last.total).toBeLessThan(first.total)
    if (rig === darkSlash) {
        expect(first.bright).toBeGreaterThan(MIN_EDGE_PIXELS)
        expect(samples[3].y).toBeGreaterThan(first.y + 8)
    } else {
        expect(samples[8].width).toBeGreaterThan(first.width)
        expect(samples[8].bright).toBeGreaterThan(MIN_EDGE_PIXELS)
        expect(samples.every((s) => s.center < s.total * 0.02)).toBe(true)
        expect(last.total).toBeLessThan(samples[8].total * 0.1)
    }
})
