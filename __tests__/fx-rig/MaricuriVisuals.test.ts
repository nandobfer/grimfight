import sharp from "sharp"
import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { glass } from "../../assets-src/fx/parts/maricuri"
import { maricuriVisuals as visuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { GAS_RADIUS_RATIO, gasScale } from "../../src/game/fx/MaricuriFxGeometry"

const alpha = 96
it.each(Object.values(visuals))("exports stable cropped frames and centered anchors: $id", async (visual) => {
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
            for (const axis of [1, -1, w, -w]) {
                const pixel = ((w + 1) * w) / 2
                expect(Math.max(...[radius - 1, radius].map((d) => rgba[4 * (pixel + d * axis) + 3]))).toBeGreaterThan(alpha)
            }
            expect(radius * gasScale(91, rig.width, rig.resolution)).toBeCloseTo(91)
        }
    })
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length / 2)].rgba)).toBe(false)
    if (rig.clip.loop) {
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
