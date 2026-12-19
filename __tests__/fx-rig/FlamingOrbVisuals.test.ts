import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it("keeps a hot center and compact rotating flames throughout the preparation loop", async () => {
    const visual = fireVisuals.flamingOrb
    expect(visual.purpose).toBe("preparation")
    const matches = effects.filter(r => r.id === visual.id)
    expect(matches).toHaveLength(1)
    const [rig] = matches
    expect(rig).toMatchObject({ orientation: "radial", anchor: { x: .5, y: .5 }, clip: { loop: true } })
    const { rows, rgba } = await render(rig)
    expect(rgba.equals((await render(rig)).rgba)).toBe(true)
    expect(rgba.equals((await render({ ...rig, seed: rig.seed + 1 })).rgba)).toBe(false)
    const size = rig.width * rig.resolution
    expect(rig.width).toBe(rig.height)
    const center = size / 2
    for (const { rgba: pixels, rect } of rows) {
        const offset = (center * size + center) * 4
        expect(Math.min(...pixels.subarray(offset, offset + 4))).toBeGreaterThan(225)
        expect(Math.min(rect.x, rect.y, size - rect.x - rect.width, size - rect.y - rect.height)).toBeGreaterThan(0)
        // Compare the opaque envelope around the anchor, ignoring the translucent halo.
        const reach = [0, 0, 0, 0]
        for (let i = 0; i < size * size; i++) {
            if (pixels[i * 4 + 3] < 200) continue
            const x = i % size + .5 - center, y = Math.floor(i / size) + .5 - center
            reach[0] = Math.max(reach[0], x)
            reach[1] = Math.max(reach[1], -x)
            reach[2] = Math.max(reach[2], y)
            reach[3] = Math.max(reach[3], -y)
        }
        expect(Math.max(...reach) / Math.min(...reach)).toBeLessThan(2)
    }
})
