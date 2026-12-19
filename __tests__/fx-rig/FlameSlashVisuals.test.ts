import { expect, it, vi } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { FANDRAL_FLAME_SLASH_DURATION_MS } from "../../src/game/creature/classes/FandralFlameSlash"

it("renders a deterministic, unclipped crossing with a single hot flash and fading embers", async () => {
    const rigs = effects.filter((r) => r.id === fireVisuals.flameSlash.id)
    expect(rigs).toHaveLength(1)
    const [rig] = rigs
    expect(rig.anchor).toEqual({ x: 0.5, y: 0.5 })
    expect(rig.clip.loop).toBe(false)
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
        throw Error("ambient RNG")
    })
    const [a, b] = await Promise.all([render(rig), render(rig)]).finally(() => random.mockRestore())
    expect(a.json.clips.play.duration).toBeCloseTo(FANDRAL_FLAME_SLASH_DURATION_MS)
    const flash = rig.clip.phases.find(([id]) => id === "contact")![1] * rig.clip.count
    const hot = a.rows.map(({ rgba, rect }, i) => {
        expect(Buffer.from(rgba).equals(b.rows[i].rgba)).toBe(true)
        expect(
            Math.min(rect.x, rect.y, rig.width * rig.resolution - rect.x - rect.width, rig.height * rig.resolution - rect.y - rect.height),
        ).toBeGreaterThan(0)
        let count = 0
        for (let j = 0; j < rgba.length; j += 4) if (rgba[j + 2] > 180 && rgba[j + 3] > 180) count++
        return count
    })
    expect(hot.indexOf(Math.max(...hot))).toBe(flash)
    expect(hot.slice(flash)).toEqual([...hot.slice(flash)].sort((x, y) => y - x))
    expect(hot.at(-1)).toBe(0)
    expect(a.rows.at(-1)!.rect.width).toBeGreaterThan(0)
})
