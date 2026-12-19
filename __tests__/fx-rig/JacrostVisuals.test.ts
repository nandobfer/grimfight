import { expect, it } from "vitest"
import sharp from "sharp"
import { snowball } from "../../assets-src/fx/snowball/snowball.fx"
import { protectiveFrost } from "../../assets-src/fx/protective-frost/protective-frost.fx"
import { powder } from "../../assets-src/fx/parts/snow"
import { compose } from "../../scripts/fx-rig/compose"
import { checkAtlas, render } from "../../scripts/fx-rig/render"

it.each([snowball, protectiveFrost])("exports a seamless deterministic $id loop", async (rig) => {
    const atlas = await render(rig)
    expect(atlas.json.meta.uniqueFrames).toBe(rig.clip.count)
    expect(atlas.json.meta.anchor).toEqual(rig.anchor)
    expect(rig.clip.loop).toBe(true)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    const pixels = (index: number) =>
        sharp(Buffer.from(compose(rig, index)))
            .raw()
            .toBuffer()
    expect((await pixels(0)).equals(await pixels(rig.clip.count))).toBe(true)
})

it("keeps powder moving independently from the turning core", () => {
    const sample = (distance: number) => powder(1, distance, 1, 1, 1)(0.5, () => 0, snowball.palette)
    expect(sample(-30)).toContain("translate(-")
    expect(sample(30)).not.toContain("translate(-")
    expect(snowball.layers.find((l) => l.id === "dust")?.rotation).toBeUndefined()
    expect(snowball.layers.find((l) => l.id === "turn")?.rotation).toBeDefined()
})
