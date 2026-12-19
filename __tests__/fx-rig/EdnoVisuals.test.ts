import { expect, it } from "vitest"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { effects } from "../../scripts/fx-rig/effects"
import { ednoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { EDNO_SHIELD_WIDTH } from "../../src/game/creature/classes/EdnoAegis"

it.each(Object.values(ednoVisuals))("exports deterministic, padded $id frames", async (visual) => {
    const rigs = effects.filter((r) => r.id === visual.id)
    expect(rigs).toHaveLength(1)
    const [rig] = rigs
    const loop = visual === ednoVisuals.shield
    expect(rig).toMatchObject({ orientation: "right", anchor: { x: 0.5, y: 0.5 }, clip: { loop } })
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    expect(atlas.rgba.equals((await render(rig)).rgba)).toBe(true)
    expect(atlas.json.meta.uniqueFrames).toBe(rig.clip.count)
    if (loop) {
        const width = rig.width * rig.resolution,
            height = rig.height * rig.resolution
        for (const { rgba } of atlas.rows) {
            for (let y = (height - EDNO_SHIELD_WIDTH) / 2; y < (height + EDNO_SHIELD_WIDTH) / 2; y++) {
                const row = rgba.subarray(y * width * 4, (y + 1) * width * 4)
                expect(row.some((v, i) => i % 4 === 3 && v > 60)).toBe(true)
            }
        }
        const changes = atlas.rows.map(({ rgba }, i) => {
            const next = atlas.rows[(i + 1) % atlas.rows.length].rgba
            return rgba.reduce((sum, v, k) => sum + Math.abs(v - next[k]), 0)
        })
        expect(changes.at(-1)).toBeLessThan(2 * Math.max(...changes.slice(0, -1)))
    }
})
