import { it, expect } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { alphaBounds } from "../../scripts/fire-atlas/trim"
import { blood, drop } from "../../assets-src/fx/parts/physical-impact"
import { physicalImpactVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it("shares the wet material between the dispersing and settled drops", () => {
    const wet = drop(2, 3, 0.5, 45, blood)
    expect(wet).toContain("translate(2 3) rotate(45) scale(0.5)")
    expect(wet).toContain(blood.shine)
    expect(drop(2, 3, 0.5, 45, { ...blood, shine: "#ffffff" })).not.toBe(wet)
})

it.each(Object.values(physicalImpactVisuals))("centers $id and preserves material in every crop", async (visual) => {
    const rig = effects.find((e) => e.id === visual.id)!
    const { rows, json } = await render(rig)
    expect(json.meta.anchor).toEqual({ x: 0.5, y: 0.5 })
    const areas = rows.map(({ name, rgba, rect }) => {
        let red = 0,
            ivory = 0
        for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i + 3] < 128) continue
            if (rgba[i] > 2 * rgba[i + 1]) red++
            if (rgba[i] > 200 && rgba[i + 1] > 190 && rgba[i + 2] > 140) ivory++
        }
        if (visual === physicalImpactVisuals.bone) {
            expect(red).toBe(0)
            expect(ivory).toBeGreaterThan(0)
        } else if (visual === physicalImpactVisuals.smoke) {
            expect(red).toBe(0)
            expect(rgba.some((v,i)=>i%4===2 && v>rgba[i-2] && rgba[i+1]>128)).toBe(true)
        } else expect(red).toBeGreaterThan(0)
        if (visual !== physicalImpactVisuals.pool) {
            const { frame, spriteSourceSize: offset, sourceSize } = json.frames[name]
            expect(offset.x + frame.w / 2).toBe(sourceSize.w * rig.anchor.x)
            expect(offset.y + frame.h / 2).toBe(sourceSize.h * rig.anchor.y)
            if (name === "bone-shard-0") {
                const ink = alphaBounds(rgba, sourceSize.w, sourceSize.h)!
                expect(ink.y + ink.height / 2).toBeGreaterThan(sourceSize.h / 2)
                expect(offset.y).toBeLessThan(ink.y)
            }
        }
        return rect.width * rect.height
    })
    if (visual === physicalImpactVisuals.pool) expect(areas.at(-1)).toBeGreaterThan(areas[0])
    else expect(new Set(areas).size).toBeGreaterThan(1)
})
