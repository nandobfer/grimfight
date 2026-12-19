import sharp from "sharp"
import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { compose } from "../../scripts/fx-rig/compose"
import { measureGas } from "./maricuriCoverage"
import { glass } from "../../assets-src/fx/parts/maricuri"
import { maricuriVisuals as visuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { GAS_RADIUS_RATIO, gasScale } from "../../src/game/fx/MaricuriFxGeometry"

const alpha = 96
function checkVapor(rgba: Uint8Array, w: number, radius: number) {
    const m = measureGas(rgba, w, radius)
    expect(m.coverage).toBeGreaterThan(0.72)
    expect(m.shortest).toBeGreaterThan(0.72)
    expect(m.longest).toBeGreaterThan(0.96)
    expect(m.longest - m.shortest).toBeGreaterThan(0.08)
    expect(m.fringe).toBeLessThan(Math.min(m.core, m.body) / 2)
    expect(Math.max(m.core, m.body)).toBeLessThan(165)
    expect(m.spike).toBeLessThan(0.04)
    expect(m.abrupt).toBeLessThan(0.12)
}

it.each(Object.values(visuals))("exports stable cropped frames and centered anchors: $id", { timeout: 60000 }, async (visual) => {
    const matches = effects.filter((r) => r.id === visual.id)
    expect(matches).toHaveLength(1)
    const [rig] = matches
    const { rows, json } = await render(rig),
        repeat = await render(rig)
    expect(rig.clip.loop).toBe(visual === visuals.gas)
    expect(json.meta.anchor).toEqual({ x: 0.5, y: 0.5 })
    const w = rig.width * rig.resolution
    rows.forEach(({ name, rect, rgba }, i) => {
        expect(rgba.equals(repeat.rows[i].rgba)).toBe(true)
        expect(json.frames[name].spriteSourceSize).toEqual({ x: rect.x, y: rect.y, w: rect.width, h: rect.height })
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, w - rect.y - rect.height)).toBeGreaterThan(0)
        if (rig.clip.loop) {
            const radius = w * GAS_RADIUS_RATIO
            const vapor = compose({ ...rig, layers: rig.layers.filter((l) => l.id !== "effervescence") }, i)
            expect(vapor).not.toMatch(/<circle\b|clipPath|stroke[=-]/)
            expect(compose(rig, i)).not.toMatch(/stroke-dash|clip-path/)
            checkVapor(rgba, w, radius)
            expect(radius * gasScale(91, rig.width, rig.resolution)).toBeCloseTo(91)
        }
    })
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length / 2)].rgba)).toBe(false)
    if (rig.clip.loop) {
        expect(json.clips.play).toMatchObject({ count: 18, fps: 15, duration: 1200 })
        // Negative controls: impose markers over the real gas, or cut the plume short.
        const radius = w * GAS_RADIUS_RATIO
        for (const defect of ["dashes", "line", "disc", "cut", "small", "dots"]) {
            const pixels = Buffer.from(rows[0].rgba)
            for (let i = 0; i < w * w; i++) {
                const x = (i % w) + 0.5 - w / 2,
                    y = Math.floor(i / w) + 0.5 - w / 2
                const d = Math.hypot(x, y),
                    a = Math.atan2(y, x)
                const ring = Math.abs(d - radius) < 1
                if (
                    (ring && (defect === "line" || (defect === "dashes" && Math.cos(12 * a) > 0))) ||
                    (defect === "dots" && Math.hypot(d - radius, (radius * Math.sin(12 * a)) / 12) < 1.6) ||
                    (defect === "disc" && d <= radius)
                )
                    pixels[i * 4 + 3] = 255
                if ((defect === "cut" && d > radius * 0.93) || (defect === "small" && d > radius * 0.6)) pixels[i * 4 + 3] = 0
            }
            expect(() => checkVapor(pixels, w, radius), defect).toThrow()
        }
        const difference = (index: number) => rows[0].rgba.reduce((sum, v, i) => sum + Math.abs(v - rows[index].rgba[i]), 0)
        expect(difference(rows.length - 1)).toBeLessThan(difference(rows.length / 2))
    }
})

async function masks(input: Buffer, width: number) {
    const data = await sharp(input).resize(width, width).extractChannel("alpha").raw().toBuffer()
    const area = data.map((a) => Number(a >= alpha))
    const edge = area.map((v, i) => Number(v && [1, -1, width, -width].some((d) => !area[i + d])))
    return [area, edge]
}

// Eigenvalue contrast of the central moments is independent of color, scale and orientation.
function elongation(mask: Buffer) {
    const width = Math.sqrt(mask.length)
    let x = 0,
        y = 0,
        xx = 0,
        yy = 0,
        xy = 0,
        n = 0
    mask.forEach((v, i) => {
        if (!v) return
        const u = i % width,
            w = Math.floor(i / width)
        n++
        x += u
        y += w
        xx += u * u
        yy += w * w
        xy += u * w
    })
    xx -= (x * x) / n
    yy -= (y * y) / n
    xy -= (x * y) / n
    return Math.hypot(xx - yy, 2 * xy) / (xx + yy)
}

function distinct(a: Buffer[], b: Buffer[]) {
    if (Math.abs(elongation(a[0]) - elongation(b[0])) < 0.1) return false
    return a.every((m, i) => m.reduce((sum, v, j) => sum + Number(v !== b[i][j]), 0) > m.length * 0.025)
}

it.each([16, 32])("distinguishes local glass and composed silhouettes at %i px", async (width) => {
    const local = (path: string, color: string) =>
        masks(
            Buffer.from(
                `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-16 -16 32 32"><path d="${path}" fill="${color}"/></svg>`
            ),
            width
        )
    const small = await local(glass.small, "red")
    expect(distinct(small, await local(glass.small, "blue"))).toBe(false)
    expect(distinct(small, await local(glass.large, "blue"))).toBe(true)
    const final = async (id: string) => {
        const rig = effects.find((r) => r.id === id)!
        const { rows } = await render(rig)
        const size = rig.width * rig.resolution
        return masks(
            await sharp(rows[0].rgba, { raw: { width: size, height: size, channels: 4 } })
                .png()
                .toBuffer(),
            width
        )
    }
    expect(distinct(await final(visuals.small.id), await final(visuals.large.id))).toBe(true)
})
