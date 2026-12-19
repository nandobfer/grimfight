import { it, expect } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { dranhoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { inventory } from "../../docs/evidence/gri-107/inventory.json"

it.each(Object.values(dranhoVisuals))("$id exports deterministic, continuous loops with transparent margins", async (visual) => {
    const definitions = effects.filter((e) => e.id === visual.id)
    expect(definitions).toHaveLength(1)
    const [rig] = definitions
    expect(inventory).toHaveProperty(rig.id)
    expect(rig.clip.loop).toBe(true)
    expect(rig.orientation).toBe(visual === dranhoVisuals.ally || visual === dranhoVisuals.pulse ? "right" : "radial")
    const a = await render(rig),
        b = await render(rig)
    expect(a.json).toEqual(b.json)
    expect(a.rgba.equals(b.rgba)).toBe(true)
    expect(a.json.meta.uniqueFrames).toBe(rig.clip.count)
    const differences = a.rows.map(({ rgba, rect }, i) => {
        expect(
            Math.min(
                rect.x,
                rect.y,
                rig.width * rig.resolution - rect.x - rect.width,
                rig.height * rig.resolution - rect.y - rect.height
            )
        ).toBeGreaterThan(0)
        const next = a.rows[(i + 1) % a.rows.length].rgba
        return rgba.reduce((sum, v, j) => sum + Math.abs(v - next[j]), 0)
    })
    expect(differences.at(-1)!).toBeLessThanOrEqual(2 * Math.max(...differences.slice(0, -1)))
})
