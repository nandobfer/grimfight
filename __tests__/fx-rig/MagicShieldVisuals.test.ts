import { expect, it } from "vitest"
import { magicShield as rig } from "../../assets-src/fx/magic-shield/magic-shield.fx"
import { render } from "../../scripts/fx-rig/render"

const RIM_ALPHA = 170
const CENTER_TOLERANCE = 2

it("forms a centered transparent shell, pulses and dissolves inside the logical frame", async () => {
    const { rows, json, rgba } = await render(rig)
    const again = await render(rig)
    expect(again.json).toEqual(json)
    expect(Buffer.compare(again.rgba, rgba)).toBe(0)
    expect(json.clips.play.loop).toBe(false)
    expect(json.animations.play).toHaveLength(rig.clip.count)
    expect(rig.anchor).toEqual({ x: .5, y: .5 })
    const size = 192 * rig.resolution
    const coverage = rows.map(({ rect, rgba: pixels, name }) => {
        expect(json.frames[name].sourceSize).toEqual({ w: size, h: size })
        expect(Math.min(rect.x, rect.y, size - rect.x - rect.width, size - rect.y - rect.height)).toBeGreaterThan(0)
        let total = 0
        for (let i = 3; i < pixels.length; i += 4) total += pixels[i]
        expect(total).toBeGreaterThan(0)
        return total
    })
    const peak = coverage.indexOf(Math.max(...coverage))
    const phase = (id: string) => rig.clip.phases.find(([key]) => key === id)![1]
    expect(peak / rows.length).toBeGreaterThanOrEqual(phase('pulse'))
    expect(peak / rows.length).toBeLessThan(phase('hold'))
    expect(coverage.at(-1)!).toBeLessThan(coverage[0])
    const alpha = (x: number, y: number) => rows[peak].rgba[4 * (y * size + x) + 3]
    const mid = size / 2
    expect(alpha(mid, mid)).toBeLessThan(RIM_ALPHA / 3)
    const radii = [[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy]) => {
        // Measure from outside: moving reflections can cross the inner lip.
        for (let d = mid - 1; d > 0; d--) if (alpha(mid + dx*d, mid + dy*d) >= RIM_ALPHA) return d
        throw Error('Open shell at peak')
    })
    expect(Math.min(...radii)).toBeGreaterThan(mid * .6)
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThanOrEqual(CENTER_TOLERANCE * rig.resolution)
})
