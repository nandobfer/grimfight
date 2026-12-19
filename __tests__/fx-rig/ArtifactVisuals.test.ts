import { expect, it } from "vitest"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { ludensTempest } from "../../assets-src/fx/ludens-tempest/ludens-tempest.fx"
import { titanicHydra } from "../../assets-src/fx/titanic-hydra/titanic-hydra.fx"
import { MANA_ART_RADIUS } from "../../src/game/fx/ArtifactGeometry"
import { isWithinRange } from "../../src/game/creature/TargetDistance"
import { TitanicHydraCone } from "../../src/game/systems/Items/TitanicHydraCone"

const VISIBLE = 24,
    AA = 1.5,
    MAX_FILL = 0.5,
    MAX_OVERLAP_MEAN = 0.62
const cone = new TitanicHydraCone({ x: 0, y: 0 }, { x: 0, y: 0 })
type Atlas = Awaited<ReturnType<typeof render>>
function pixels({ json, rgba, raw }: Atlas, name: string) {
    const { frame: f, sourceSize: s, spriteSourceSize: o } = json.frames[name]
    const { anchor, resolution } = json.meta
    expect(Math.min(o.x, o.y, s.w - o.x - f.w, s.h - o.y - f.h)).toBeGreaterThan(0)
    expect(f.x + f.w).toBeLessThanOrEqual(raw.width)
    expect(f.y + f.h).toBeLessThanOrEqual(raw.height)
    const points = []
    for (let i = 0; i < f.h; i++)
        for (let j = 0; j < f.w; j++) {
            const alpha = rgba[4 * ((i + f.y) * raw.width + j + f.x) + 3]
            if (alpha < VISIBLE) continue
            const x = (o.x + j + 0.5 - s.w * anchor.x) / resolution,
                y = (o.y + i + 0.5 - s.h * anchor.y) / resolution
            points.push({ x, y, alpha: alpha / 255, d: Math.hypot(x, y) })
        }
    return points
}

it.each([
    [ludensTempest, 350],
    [titanicHydra, 250],
] as const)("exports a deterministic single impact $id", async (rig, duration) => {
    const a = await render(rig),
        b = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, a)
    expect(a.rgba.equals(b.rgba)).toBe(true)
    expect(a.json).toEqual(b.json)
    expect(a.json.meta.uniqueFrames).toBe(rig.clip.count)
    expect(a.json.clips.play).toMatchObject({ duration, loop: false })
    const radial = rig === ludensTempest
    const radius = radial ? MANA_ART_RADIUS : cone.radius
    const masks = a.json.animations.play.map((name, i) => {
        expect(name).toBe(`${rig.id}-${i}`)
        const pts = pixels(a, name)
        expect(pts.every(({ x, y }) => isWithinRange(0, 0, x, y, radius + AA))).toBe(true)
        if (!radial) expect(pts.every(({ x, y }) => x >= -AA && Math.abs(y) <= x * Math.tan(cone.halfAngle) + AA)).toBe(true)
        const fill = pts.filter((p) => Math.abs(p.y) < 8 && (radial ? Math.abs(p.x) < 12 : p.x > 11 && p.x < 20))
        expect(fill.reduce((m, p) => Math.max(m, p.alpha), 0)).toBeLessThan(MAX_FILL)
        return pts
    })
    const peak = masks[0]
    expect(peak.some((p) => p.d < AA)).toBe(true)
    expect(masks.at(-1)!.length).toBeLessThan(peak.length)
    const half = radial ? Math.PI : cone.halfAngle
    for (let i = -16; i <= 16; i++) {
        const angle = (half * i) / 16
        expect(
            peak.some((p) => p.alpha > MAX_FILL && Math.hypot(p.x - radius * Math.cos(angle), p.y - radius * Math.sin(angle)) < 2 * AA),
        ).toBe(true)
    }
    if (radial) return
    for (let i = 0; i < 16; i++)
        for (const d of [0, 4, 180]) {
            const a = (i * Math.PI) / 8
            const c = new TitanicHydraCone({ x: 25, y: 35, facing: "up" }, { x: 25 + d * Math.cos(a), y: 35 + d * Math.sin(a) })
            const cos = Math.cos(c.angle),
                sin = Math.sin(c.angle)
            for (const sign of [-1, 1])
                for (const r of [0.25, 0.5, 0.75]) {
                    const x = c.radius * r * Math.cos(half),
                        y = sign * c.radius * r * Math.sin(half)
                    expect(peak.some((p) => Math.hypot(x - p.x, y - p.y) < AA)).toBe(true)
                }
            expect(
                peak
                    .filter((p) => p.d < c.radius - AA && p.x * Math.tan(half) - Math.abs(p.y) > AA)
                    .every((p) => c.contains({ x: c.x + p.x * cos - p.y * sin, y: c.y + p.y * cos + p.x * sin })),
            ).toBe(true)
        }
})

it("keeps the primary silhouette readable across both clips", async () => {
    const [mana, hydra] = await Promise.all([render(ludensTempest), render(titanicHydra)])
    for (const [i, row] of hydra.rows.entries()) {
        let sum = 0
        for (let y = -16; y < 16; y++)
            for (let x = -10; x < 10; x++) {
                const alpha = (a: Atlas, dx: number) => {
                    const { anchor, logical, resolution: r } = a.json.meta
                    const index =
                        Math.floor((logical.h * anchor.y + y) * r) * logical.w * r + Math.floor((logical.w * anchor.x + x + dx) * r)
                    return a.rows[i].rgba[index * 4 + 3] / 255
                }
                sum += 1 - (1 - alpha(mana, 0)) * (1 - alpha(hydra, TitanicHydraCone.inset))
            }
        expect(sum / 640, row.name).toBeLessThan(MAX_OVERLAP_MEAN)
    }
})
