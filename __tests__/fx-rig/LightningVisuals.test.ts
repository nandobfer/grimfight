import { expect, it } from "vitest"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { chainlightning } from "../../assets-src/fx/chainlightning/chainlightning.fx"
import { lightninghit } from "../../assets-src/fx/lightninghit/lightninghit.fx"

it.each([chainlightning, lightninghit])("keeps $id registered pixels centered on the contact", async (rig) => {
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    const x = rig.anchor.x * rig.width * rig.resolution
    const y = rig.anchor.y * rig.height * rig.resolution
    const energy = atlas.rows.map(({ rgba, rect }, i) => {
        if (i === 0) {
            const pixel = 4 * (y * rig.width * rig.resolution + x)
            expect(Math.min(...rgba.subarray(pixel, pixel + 4))).toBeGreaterThan(175)
        }
        expect(Math.max(rect.width, rect.height)).toBeLessThan(rig.width * rig.resolution)
        return rgba.reduce((sum, v, index) => sum + (index % 4 === 3 ? v : 0), 0)
    })
    expect(atlas.json.clips.play.loop).toBe(false)
    expect(energy.at(-1)!).toBeLessThan(energy[0] / 3)
    if (rig === lightninghit) {
        expect(energy.indexOf(Math.max(...energy))).toBeLessThan(energy.length / 3)
        expect(energy.at(-1)!).toBeLessThan(energy[0] / 10)
    }
})
