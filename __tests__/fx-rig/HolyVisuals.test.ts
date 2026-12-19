import { expect, it, vi } from "vitest"
import { holyHit } from "../../assets-src/fx/holy-hit/holy-hit.fx"
import { brokenRing, radialSparks, rupture, streaks } from "../../assets-src/fx/parts/holy"
import { holybolt } from "../../assets-src/fx/holybolt/holybolt.fx"
import { holyHeal } from "../../assets-src/fx/holy-heal/holy-heal.fx"
import { glint, halo, holy, sparks, filament } from "../../assets-src/fx/parts/holy"
import { render } from "../../scripts/fx-rig/render"
import { sample } from "../../scripts/fx-rig/compose"

it("shares the same light primitives and seeded emitter, with rising particles only for healing", () => {
    expect(halo(8, 4)).toContain('rx="8" ry="4"')
    expect(glint(2, 3, 4, holy)).toContain("translate(2 3) scale(4)")
    expect(filament("M0 0H5", 2, holy)).toContain('stroke-width="2"')
    for (const [rig, count, rise, size] of [
        [holybolt, 13, 0, 2.6],
        [holyHeal, 24, 68, 4.8],
    ] as const) {
        const draw = rig.layers.find((l) => l.id === "motes")!.draw
        const at = (t: number) => draw(t, () => 0.25, holy)
        expect(at(0.3)).toEqual(sparks(count, rise, size)(0.3, () => 0.25, holy))
        const y = (t: number) => Number(at(t).match(/translate\(\S+ (\S+?)\)/)![1])
        if (rise) expect(y(0.4)).toBeLessThan(y(0.3))
        else expect(y(0.4)).toEqual(y(0.3))
    }
})

it("keeps a bright tip ahead of the anchor and a long tail on every pass", async () => {
    expect(holybolt.clip).toMatchObject({ count: 8, fps: 15, loop: true })
    expect(holybolt.orientation).toBe("right")
    const { rows } = await render(holybolt)
    const width = holybolt.width * holybolt.resolution
    for (const { rgba, rect } of rows) {
        const anchor = width * holybolt.anchor.x
        const row = width * holybolt.height * holybolt.resolution * holybolt.anchor.y
        expect(rgba[4 * (row + anchor + 8 * holybolt.resolution) + 3]).toBeGreaterThan(200)
        expect(anchor - rect.x).toBeGreaterThan(2 * (rect.x + rect.width - anchor))
    }
})

it("descends before the blessing and dissolves while leaving the torso readable", async () => {
    expect(holyHeal.clip).toMatchObject({ count: 11, fps: 15, loop: false })
    const shafts = holyHeal.layers.find((l) => l.id === "shafts")!
    expect(sample(shafts.sy!, 0)).toBeLessThan(sample(shafts.sy!, 3 / 11))
    const { rows } = await render(holyHeal)
    const energy = rows.map((row) => row.rgba.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0))
    expect(energy.at(-1)!).toBeLessThan(energy[0])
    expect(energy[4]).toBeGreaterThan(energy[0])
    const width = holyHeal.width * holyHeal.resolution
    const center = Math.round(holyHeal.anchor.y * holyHeal.height * holyHeal.resolution) * width + width / 2
    expect(rows[3].rgba[4 * center + 3]).toBeLessThan(128)
})
it("expands a broken ring and throws seeded glints in all quadrants", () => {
    const draw = (fn: (typeof holyHit.layers)[number]["draw"], t = 0.3) => fn(t, () => 0.5, holy)
    expect(draw(rupture(7))).toContain("scale(7)")
    expect(draw(brokenRing(11))).toContain('r="11"')
    expect(draw(streaks(3)).match(/rotate/g)).toHaveLength(3)
    const points = (t: number) =>
        [...draw(radialSparks(4, 20, 2), t).matchAll(/translate\((\S+) (\S+?)\)/g)].map(([, x, y]) => [+x, +y])
    expect(points(0.5).map((p) => p.map(Math.sign))).toEqual([
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
    ])
    expect(Math.hypot(...points(0.5)[0])).toBeCloseTo(14)
    expect(Math.hypot(...points(0.2)[0])).toBeLessThan(14)
    const ring = holyHit.layers.find((l) => l.id === "ring")!
    expect(sample(ring.sx!, 0)).toBeLessThan(sample(ring.sx!, 0.4))
    expect(draw(holyHit.layers.find((l) => l.id === "motes")!.draw)).toEqual(draw(radialSparks(16, 26, 2.4)))
})

it("shows immediate contact, expands and fades without clipping or global randomness", async () => {
    expect(holyHit).toMatchObject({ orientation: "radial", anchor: { x: 0.5, y: 0.5 }, clip: { loop: false } })
    const random = vi.spyOn(Math, "random")
    try {
        const { rows } = await render(holyHit)
        const second = await render(holyHit)
        expect(random).not.toHaveBeenCalled()
        const width = holyHit.width * holyHit.resolution
        expect(rows[0].rgba[4 * ((width / 2) * width + width / 2) + 3]).toBeGreaterThan(220)
        expect(rows[1].rect.width).toBeGreaterThan(rows[0].rect.width)
        for (const [i, { rect, rgba }] of rows.entries()) {
            expect(rgba.equals(second.rows[i].rgba)).toBe(true)
            expect(Math.min(rect.x, rect.y, width - rect.x - rect.width, width - rect.y - rect.height)).toBeGreaterThan(0)
        }
        const energy = rows.map((row) => row.rgba.reduce((sum, v, i) => sum + (i % 4 === 3 ? v : 0), 0))
        expect(energy.at(-1)!).toBeLessThan(energy[0] / 10)
    } finally {
        random.mockRestore()
    }
})
