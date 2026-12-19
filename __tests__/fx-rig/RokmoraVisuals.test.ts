import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { rokmoraVisuals as visuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each(Object.values(visuals))("exports $id with repeatable layers and clear margins", async (visual) => {
    const rigs = effects.filter((e) => e.id === visual.id)
    expect(rigs).toHaveLength(1)
    const [rig] = rigs
    expect(rig.clip.loop).toBe(visual !== visuals.wave)
    expect(rig.orientation).toBe(visual === visuals.flight ? "right" : "radial")
    const { rows } = await render(rig)
    const repeat = await render(rig)
    const w = rig.width * rig.resolution,
        h = rig.height * rig.resolution
    rows.forEach(({ rect, rgba }, i) => {
        expect(rgba.equals(repeat.rows[i].rgba)).toBe(true)
        expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
        const alpha = rgba[((h / 2) * w + w * rig.anchor.x) * 4 + 3]
        if (visual === visuals.wave) expect(alpha).toBe(0)
        if (visual === visuals.flight || visual === visuals.star) expect(alpha).toBeGreaterThan(180)
    })
    expect(rows[0].rgba.equals(rows[Math.floor(rows.length / 2)].rgba)).toBe(false)
})

it("bakes violet, amber and emerald halos and the charge ring into Canvas pixels", async () => {
    const [violet, amber, emerald, charge] = await Promise.all(
        [visuals.star, visuals.dragonStar, visuals.chaliceStar, visuals.chargedStar].map(async (visual) => {
            const rig = effects.find((e) => e.id === visual.id)!
            const { rows } = await render(rig)
            const channels = [0, 0, 0, 0]
            for (const { rgba } of rows) {
                for (let i = 0; i < rgba.length; i += 4) {
                    for (let c = 0; c < 3; c++) channels[c] += rgba[i + c] * rgba[i + 3]
                    channels[3] += rgba[i + 3]
                }
            }
            return channels
        }),
    )
    for (const star of [violet, charge]) expect(star[2]).toBeGreaterThan(Math.max(star[0], star[1]))
    expect(amber[0]).toBeGreaterThan(Math.max(amber[1], amber[2]))
    expect(emerald[1]).toBeGreaterThan(Math.max(emerald[0], emerald[2]))
    expect(charge[3]).toBeGreaterThan(violet[3])
})

it("distinguishes the three figures by opaque contours alone", async () => {
    const masks = await Promise.all(
        [visuals.archer, visuals.dragon, visuals.chalice].map(async (v) => {
            const { rows } = await render(effects.find((e) => e.id === v.id)!)
            return rows[0].rgba.filter((_, i) => i % 4 === 3).map((a) => Number(a > 175))
        }),
    )
    for (const mask of masks)
        for (const other of masks) if (mask !== other) expect(mask.filter((value, i) => value !== other[i]).length).toBeGreaterThan(80)
})
