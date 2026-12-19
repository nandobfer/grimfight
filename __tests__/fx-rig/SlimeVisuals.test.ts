import { expect, it } from "vitest"
import { slimeSplitSplash as rig } from "../../assets-src/fx/slime-split-splash/slime-split-splash.fx"
import { gel, lip, tendrils } from "../../assets-src/fx/parts/slime"
import { effects } from "../../scripts/fx-rig/effects"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { slimeVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

const floorTolerance = 2 // raster pixels, including the antialiased rim
it("reconstructs a deterministic, floor-anchored split through all trims", async () => {
    expect(effects.filter((e) => e.id === rig.id)).toEqual([rig])
    expect(slimeVisuals.splitSplash).toMatchObject({ id: rig.id, textureKey: `fx-${rig.id}`, purpose: "split" })
    expect(rig.clip).toMatchObject({ count: 24, fps: 24, loop: false })
    expect(rig.clip.phases.map(([name]) => name)).toEqual(["rupture", "stretch", "scatter", "settle"])
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    expect((await render(rig)).rgba.equals(atlas.rgba)).toBe(true)
    const h = rig.height * rig.resolution,
        w = rig.width * rig.resolution
    const floor = h * rig.anchor.y
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.875 })
    const tops = atlas.rows.map(({ name, rect, rgba }) => {
        for (let y = 0; y < h; y++) if (rgba[(y * w + w / 2) * 4 + 3]) throw Error(`Center covered: ${name}`)
        const frame = atlas.json.frames[name]
        expect(frame.sourceSize).toEqual({ w, h })
        expect(frame.spriteSourceSize).toEqual({ x: rect.x, y: rect.y, w: rect.width, h: rect.height })
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        return rect.y
    })
    expect(tops[10]).toBeLessThan(tops[0])
    expect(tops[22]).toBeGreaterThan(tops[0])
    for (const { rect } of atlas.rows.slice(-3))
        expect(Math.abs(rect.y + rect.height - floor)).toBeLessThanOrEqual(floorTolerance)
}, 15000)

it("uses independent lip and droplet parameters and leaves an open center", () => {
    const draw = (fn: ReturnType<typeof lip>) => fn(0.25, () => 0.5, gel)
    expect(draw(lip(40, 10))).toContain("M6 -1")
    expect(draw(lip(40, 10))).not.toEqual(draw(lip(40, 12)))
    const spray = draw(tendrils(3, 50, 20))
    expect(spray.match(/rotate\(/g)).toHaveLength(3)
    expect(spray).not.toEqual(draw(tendrils(3, 55, 20)))
    expect(spray).not.toEqual(draw(tendrils(3, 50, 24)))
})
