import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { fireVisuals, EffectVisualRegistry } from "../../src/game/fx/visual/EffectVisualRegistry"
import { RAY_CORE } from "../../src/game/fx/FireRayGeometry"

it.each([fireVisuals.raySource, fireVisuals.raySegment, fireVisuals.rayTip])(
    "keeps $id inside the frame and luminous without lights",
    async (visual) => {
        const rigs = effects.filter((e) => e.id === visual.id)
        expect(rigs).toHaveLength(1)
        expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
        const [rig] = rigs
        const { rows } = await render(rig)
        const w = rig.width * rig.resolution,
            h = rig.height * rig.resolution
        const hot = rows.map(({ rgba, rect }) => {
            expect(Math.min(rect.x, rect.y, w - rect.x - rect.width, h - rect.y - rect.height)).toBeGreaterThan(0)
            const center = ((h / 2) * w + w / 2) * 4
            expect(rgba[center + 3]).toBeGreaterThan(220)
            if (visual === fireVisuals.raySegment) {
                for (let x = (-RAY_CORE * rig.resolution) / 2; x < (RAY_CORE * rig.resolution) / 2; x++) {
                    expect(rgba[center + 4 * x + 1]).toBeGreaterThan(210)
                    expect(rgba[center + 4 * x + 3]).toBeGreaterThan(220)
                }
            }
            let white = 0
            for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 2] > 210 && rgba[i + 3] > 220) white++
            return white
        })
        if (visual === fireVisuals.rayTip) expect(hot.at(-1)!).toBeGreaterThan(Math.max(...hot.slice(0, -1)))
    },
)
