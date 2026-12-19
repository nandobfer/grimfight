import { expect, it, vi } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { EffectVisualRegistry, natureVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

it.each(Object.values(natureVisuals))(
    "exports one complete, deterministic $id clip",
    async (visual) => {
        expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
        const rigs = effects.filter((r) => r.id === visual.id)
        expect(rigs).toHaveLength(1)
        const [rig] = rigs
        expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
        expect(rig.clip.loop).toBe(false)
        const random = vi.spyOn(Math, "random").mockImplementation(() => {
            throw Error("ambient RNG")
        })
        const runs = await Promise.all([render(rig), render(rig)]).finally(() => random.mockRestore())
        const width = rig.width * rig.resolution,
            height = rig.height * rig.resolution
        expect(runs[0].rows).toHaveLength(rig.clip.count)
        for (const [i, { rect, rgba }] of runs[0].rows.entries()) {
            expect(Buffer.from(rgba).equals(runs[1].rows[i].rgba)).toBe(true)
            expect(Math.min(rect.x, rect.y, width - rect.x - rect.width, height - rect.y - rect.height)).toBeGreaterThan(0)
            expect(rect.width * rect.height).toBeGreaterThan(0)
        }
    },
    20000,
)
