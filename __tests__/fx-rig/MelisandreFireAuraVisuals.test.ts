import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it("keeps both wings illuminated around an open centre throughout the exported loop", async () => {
    const matches = effects.filter((e) => e.id === fireVisuals.empowerment.id)
    expect(matches).toHaveLength(1)
    const [rig] = matches
    expect(rig.clip.loop).toBe(true)
    const atlas = await render(rig)
    await checkAtlas(`public/assets/particles/rig/${rig.id}`, atlas)
    for (const { rgba } of atlas.rows) {
        const bands = [0, 0, 0]
        const w = rig.width * rig.resolution,
            h = rig.height * rig.resolution
        for (let y = h / 2; y < h * 0.7; y++)
            for (let x = 0; x < w; x++) {
                const dx = x - w / 2
                bands[Math.abs(dx) < w * 0.13 ? 1 : dx < 0 ? 0 : 2] += rgba[(y * w + x) * 4 + 3]
            }
        expect(Math.min(bands[0], bands[2])).toBeGreaterThan(bands[1] * 4)
    }
})
