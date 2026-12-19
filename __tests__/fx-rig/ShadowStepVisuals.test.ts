import { expect, it, vi } from "vitest"
import { shadowArrival } from "../../assets-src/fx/shadow-step-arrival/shadow-step-arrival.fx"
import { shadowDeparture } from "../../assets-src/fx/shadow-step-departure/shadow-step-departure.fx"
import { billows, shadow, wisps } from "../../assets-src/fx/parts/shadow-smoke"
import { render } from "../../scripts/fx-rig/render"

it.each([shadowArrival, shadowDeparture])("$id preserves its origin and animates deterministically", async (rig) => {
    const { rgba, rows, json } = await render(rig)
    expect(rgba.equals((await render(rig)).rgba)).toBe(true)
    expect(json.meta).toMatchObject({ resolution: 2, anchor: { x: 0.5, y: 0.5 }, orientation: "radial" })
    expect(json.clips.play.loop).toBe(false)
    expect(rows).toHaveLength(rig.clip.count)
    expect(json.meta.uniqueFrames).toBe(rows.length)
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    const metrics = rows.map(({ rgba, name, rect }) => {
        const { spriteSourceSize } = json.frames[name]
        expect(spriteSourceSize).toEqual({ x: rect.x, y: rect.y, w: rect.width, h: rect.height })
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        let mass = 0,
            radius = 0,
            core = 0
        for (let i = 3; i < rgba.length; i += 4) {
            const x = Math.abs(((i >> 2) % w) - w / 2)
            mass += rgba[i]
            radius += x * rgba[i]
            if (x < 6) core += rgba[i]
        }
        return { mass, radius: radius / mass, core: core / mass }
    })
    expect(metrics[0].mass).toBeGreaterThan(0)
    expect(metrics.at(-1)!.mass).toBeLessThan(metrics[0].mass * 0.1)
    const mid = metrics[Math.floor(metrics.length / 2)]
    if (rig === shadowArrival) {
        expect(mid.radius).toBeGreaterThan(metrics[0].radius)
        expect(mid.core).toBeLessThan(0.01)
    } else expect(mid.radius).toBeLessThan(metrics[0].radius)
})

it("varies roll count, direction and wisp travel without global randomness", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
        throw Error("global RNG")
    })
    try {
        const draw = (part: ReturnType<typeof billows>) => part(0.4, () => 0.45, shadow)
        expect(draw(billows(true, 6)).match(/<g /g)).toHaveLength(6)
        expect(draw(billows(true, 6))).not.toEqual(draw(billows(false, 6)))
        expect(draw(wisps(true, 10))).not.toEqual(draw(wisps(true, 20)))
    } finally {
        random.mockRestore()
    }
})
