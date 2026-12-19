import { expect, it } from "vitest"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { effects } from "../../scripts/fx-rig/effects"
import { arrow } from "../../assets-src/fx/arrow/arrow.fx"
import { silverBolt } from "../../assets-src/fx/silver-bolt/silver-bolt.fx"
import { crossbowFlash } from "../../assets-src/fx/crossbow-flash/crossbow-flash.fx"
import { silverBoltFlash } from "../../assets-src/fx/silver-bolt-flash/silver-bolt-flash.fx"

const solid = 248
async function masks(rig: typeof arrow) {
    expect(effects.filter((e) => e.id === rig.id)).toEqual([rig])
    expect(rig.orientation).toBe("right")
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    expect((await render(rig)).rgba.equals(atlas.rgba)).toBe(true)
    expect(atlas.json.animations.play).toHaveLength(rig.clip.count)
    expect(atlas.json.meta.uniqueFrames).toBeGreaterThan(1)
    expect(atlas.json.meta.anchor).toEqual(rig.anchor)
    const { width, height, resolution: r, anchor } = rig
    return atlas.rows.map(({ rgba }) => {
        const column = (x: number) =>
            Array.from({ length: height * r }, (_, y) => rgba[(y * width * r + Math.round((width * anchor.x + x) * r)) * 4 + 3])
        return { column, thickness: (x: number) => column(x).filter((a) => a >= solid).length }
    })
}

it("keeps the release anchored and gives the silver star a taller silhouette than the warm snap", async () => {
    for (const rig of [crossbowFlash, silverBoltFlash]) {
        expect(rig.clip.loop).toBe(false)
        expect((rig.clip.count * 1000) / rig.clip.fps).toBe(140)
    }
    const [warm, silver] = await Promise.all([masks(crossbowFlash), masks(silverBoltFlash)])
    for (const frames of [warm, silver]) {
        const axis = frames[0].column(0)
        expect(axis[axis.length / 2]).toBeGreaterThan(solid)
        expect(frames.at(-1)!.thickness(0)).toBe(0)
    }
    expect(silver[0].thickness(0)).toBeGreaterThan(warm[0].thickness(0))
})

it("keeps a distinct blade and fins through the loop and fades the wake into the lodged frame", async () => {
    const [basic, bolt] = await Promise.all([masks(arrow), masks(silverBolt)])
    expect(silverBolt.clip.loop).toBe(true)
    for (const frame of bolt) {
        expect(frame.thickness(9)).toBeGreaterThan(basic[0].thickness(9))
        expect(frame.thickness(-19)).toBeGreaterThan(frame.thickness(-10))
        expect(frame.thickness(-10)).toBeGreaterThan(0)
    }
    const wake = bolt.map((f) => Math.max(...f.column(-40)))
    expect(wake[0]).toBe(0)
    expect(Math.max(...wake)).toBeGreaterThan(solid)
    expect(wake.at(-1)!).toBeLessThan(wake[1])
})
