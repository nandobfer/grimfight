import { expect, it } from "vitest"
import { render } from "../../scripts/fx-rig/render"
import { effects } from "../../scripts/fx-rig/effects"
import { ragnarosLava } from "../../assets-src/fx/ragnaros-lava/ragnaros-lava.fx"
import { ragnarosLavaCone } from "../../assets-src/fx/ragnaros-lava-cone/ragnaros-lava-cone.fx"
import { ragnarosVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import {
    RAGNAROS_LAVA_RETALIATION_RANGE as radius,
    RAGNAROS_LAVA_RETALIATION_HALF_ANGLE as half,
    RAGNAROS_LAVA_RETALIATION_FX_DURATION_MS as duration,
} from "../../src/game/creature/classes/RagnarosLavaRetaliation"

it.each([ragnarosLava, ragnarosLavaCone])(
    "exports $id deterministically with its own frames",
    async (rig) => {
        expect(effects.filter((effect) => effect.id === rig.id)).toEqual([rig])
        const [a, b] = await Promise.all([render(rig), render(rig)])
        expect(a.json).toEqual(b.json)
        expect(a.rgba.equals(b.rgba)).toBe(true)
        expect(a.json.meta.uniqueFrames).toBe(rig.clip.count)
        if (rig === ragnarosLava) {
            expect(rig.id).toBe(ragnarosVisuals.body.id)
            expect(rig.clip.loop).toBe(true)
            const changes = a.rows.map(({ rgba }, i) => {
                const next = a.rows[(i + 1) % a.rows.length].rgba
                return rgba.reduce((sum, value, j) => sum + Math.abs(value - next[j]), 0)
            })
            expect(changes.at(-1)!).toBeLessThan(2 * Math.max(...changes.slice(0, -1)))
            return
        }
        expect(rig.id).toBe(ragnarosVisuals.cone.id)
        expect(rig.orientation).toBe("right")
        expect(rig.clip.loop).toBe(false)
        expect((1000 * rig.clip.count) / rig.clip.fps).toBeCloseTo(duration)
        // Compare opaque pixels in untrimmed world coordinates, allowing one sample for antialiasing.
        const { width, height, resolution, anchor } = rig
        const tolerance = 1 / resolution
        for (const [index, { rgba }] of a.rows.entries()) {
            let interiorAlpha = 0, samples = 0
            let far = 0,
                upper = 0,
                lower = 0,
                overflow = 0
            for (let i = 0; i < rgba.length; i += 4) {
                const x = (((i / 4) % (width * resolution)) + 0.5) / resolution - width * anchor.x
                const y = (Math.floor(i / 4 / (width * resolution)) + 0.5) / resolution - height * anchor.y
                const distance = Math.hypot(x, y)
                // Sample the lane occupied by aligned targets, excluding the flash, edges and crest.
                if (x > radius * 0.35 && x < radius * 0.8 && Math.abs(y) < radius * 0.12) {
                    interiorAlpha += rgba[i + 3] / 255
                    samples++
                }
                if (rgba[i + 3] < 96) continue
                overflow = Math.max(overflow, distance - radius, Math.abs(y) * Math.cos(half) - x * Math.sin(half))
                far = Math.max(far, x)
                upper = Math.max(upper, -y)
                lower = Math.max(lower, y)
            }
            expect(interiorAlpha / samples).toBeLessThan(0.35)
            expect(overflow).toBeLessThanOrEqual(tolerance)
            if (index === 0) {
                expect(far).toBeGreaterThan(radius - 2 * tolerance)
                expect(Math.min(upper, lower)).toBeGreaterThan(radius * Math.sin(half) - 2 * tolerance)
            }
        }
    },
    30000,
)
