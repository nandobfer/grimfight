import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { necromancyVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each([
    necromancyVisuals.bolt,
    necromancyVisuals.drainSource,
    necromancyVisuals.drainPulse,
    necromancyVisuals.drainReceiver,
    necromancyVisuals.souls,
])("exports $id with stable pivot and transparent margins", async (visual) => {
    const rig = effects.find((e) => e.id === visual.id)!
    const { rows, json, rgba } = await render(rig)
    const repeat = await render(rig)
    expect(repeat.json).toEqual(json)
    expect(repeat.rgba.equals(rgba)).toBe(true)
    expect(json.meta.anchor).toEqual(rig.anchor)
    if (visual === necromancyVisuals.bolt) expect(json.clips.play).toMatchObject({ count: 8, fps: 15, loop: true })
    if (visual === necromancyVisuals.souls) expect(json.clips.play).toMatchObject({ count: 11, fps: 15, loop: false })
    const width = rig.width * rig.resolution,
        height = rig.height * rig.resolution
    for (const { rect, rgba: pixels } of rows) {
        expect(Math.min(rect.x, rect.y, width - rect.x - rect.width, height - rect.y - rect.height)).toBeGreaterThan(0)
        if (rig.orientation === "right") {
            const x = width * rig.anchor.x
            expect(x - rect.x).toBeGreaterThan(rect.width / 2)
            expect(pixels[4 * ((width * height) / 2 + x) + 3]).toBeGreaterThan(200)
        }
    }
    expect(rows[0].rgba.equals(rows[1].rgba)).toBe(false)
})
