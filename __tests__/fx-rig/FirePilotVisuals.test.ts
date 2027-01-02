import { it, expect } from "vitest"
import { compose, sample } from "../../scripts/fx-rig/compose"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"
import { cropRgba } from "../../scripts/fire-atlas/trim"
import { explosionBounds } from "../../src/game/fx/FireCombatGeometry"

// The hot front (not the translucent glow or stray sparks) should reach the four
// sides of the damage rectangle at peak. Sample narrow strips through its center.
const FRONT_ALPHA = 210
const FRONT_TOLERANCE = 10

it("opens the explosion over the offset body, with ignition at the target", async () => {
    const rig = effects.find((e) => e.id === "explosion")!
    const { rows } = await render(rig)
    const peak = rig.clip.phases.find(([name]) => name === "peak")![1]
    const { dx, dy, width, height } = explosionBounds
    const alpha = (index: number, x: number, y: number) => {
        const px = Math.round((rig.anchor.x * rig.width + x) * rig.resolution)
        const py = Math.round((rig.anchor.y * rig.height + y) * rig.resolution)
        return rows[index].rgba[4 * (py * rig.width * rig.resolution + px) + 3]
    }
    expect(alpha(0, 0, 0)).toBeGreaterThan(FRONT_ALPHA)
    for (const [vx, vy, radius] of [[1, 0, width / 2], [-1, 0, width / 2], [0, 1, height / 2], [0, -1, height / 2]]) {
        let extent = 0
        for (let d = 0; d < radius * 2; d++) {
            for (let s = -3; s <= 3; s++) {
                if (alpha(Math.round(peak * rig.clip.count), dx + d * vx + s * vy, dy + d * vy + s * vx) >= FRONT_ALPHA) extent = d
            }
        }
        expect(Math.abs(extent - radius)).toBeLessThan(FRONT_TOLERANCE)
    }
})

it("samples normalized keys with holds and easing, rejecting ambiguous keys", () => {
    expect(
        [0, 0.25, 0.5, 1].map((t) =>
            sample(
                [
                    [0.25, 1],
                    [0.75, 3],
                ],
                t,
            ),
        ),
    ).toEqual([1, 1, 2, 3])
    expect(
        sample(
            [
                [0, 0],
                [1, 1, "out"],
            ],
            0.5,
        ),
    ).toBeGreaterThan(0.5)
    expect(() =>
        sample(
            [
                [0, 1],
                [0, 2],
            ],
            0,
        ),
    ).toThrow()
})
it.each(effects)("round trips every $id crop, with deterministic variation and a stable anchor", async (rig) => {
    const index = Math.floor(rig.clip.count / 3),
        svg = compose(rig, index)
    expect(compose({ ...rig, seed: rig.seed + 1 }, index)).not.toBe(svg)
    effects
        .slice()
        .reverse()
        .forEach((r) => compose(r, 0))
    expect(compose(rig, index)).toBe(svg)
    expect(() => compose({ ...rig, anchor: { x: -1, y: 0 } }, 0)).toThrow()
    const { rows, json, rgba, raw } = await render(rig)
    if (rig.id.startsWith("remulo-")) {
        const variation = await render({ ...rig, seed: rig.seed + 1 })
        expect(variation.rows[index].rgba).not.toEqual(rows[index].rgba)
    }
    const energies = rows.map(({ name, rgba: pixels, rect }) => {
        const { frame, sourceSize, spriteSourceSize } = json.frames[name]
        expect([spriteSourceSize.x, spriteSourceSize.y]).toEqual([rect.x, rect.y])
        expect(Buffer.from(cropRgba(rgba, raw.width, { ...rect, x: frame.x, y: frame.y })).equals(cropRgba(pixels, sourceSize.w, rect))).toBe(true)
        const anchor = (Math.round(sourceSize.h * rig.anchor.y) * sourceSize.w + Math.round(sourceSize.w * rig.anchor.x)) * 4
        if (rig.id === "fireball") {
            expect(pixels[anchor + 3]).toBeGreaterThan(240)
            expect(rect.x).toBeLessThan(sourceSize.w * rig.anchor.x - 45)
            expect(rect.x + rect.width).toBeLessThan(sourceSize.w * rig.anchor.x + 35)
        }
        if (rig.id === "cassio-bolt") expect(pixels[anchor + 3]).toBeGreaterThan(240)
        let energy = 0
        for (let i = 3; i < pixels.length; i += 4) energy += pixels[i]
        return energy
    })
    if (!rig.clip.loop) {
        // Emitter frames are independent variants, not stages of a fade.
        if (rig.clip.phases[0][0] === 'variants') {
            expect(json.meta.uniqueFrames).toBe(rig.clip.count)
            expect(Math.min(...energies)).toBeGreaterThan(0)
            return
        }
        if (rig.id === 'blood-pool') {
            expect(energies.at(-1)).toBeGreaterThan(energies[0])
            return
        }
        if (rig.id === "fire-ray-tip") {
            expect(energies.at(-1)!).toBeGreaterThan(Math.max(...energies.slice(0, -1)))
            return
        }
        // Uriel's pillar charges up to the slam; the shockwave and dissolution start at full strength.
        if (rig.id === "uriel-light-pillar") {
            expect(energies.at(-1)!).toBeGreaterThan(Math.max(...energies.slice(0, -1)))
            return
        }
        if (rig.id === "uriel-celestial-wrath" || rig.id === "uriel-ground-end") {
            expect(energies[0]).toBeGreaterThan(Math.max(...energies.slice(1)))
            expect(energies.at(-1)).toBeLessThan(energies[0])
            return
        }
        // Pressure peaks before switching to the separate burst atlas.
        if (rig.id === "frozen" || rig.id === "maricuri-flask-small" || rig.id === "maricuri-flask-large" || rig.id === "rodolfo-nuclear-ignition") {
            expect(energies.at(-1)!).toBeGreaterThan(energies[0])
            return
        }
        expect(energies[0]).toBeGreaterThan(energies.at(-1)!)
        expect(Math.max(...energies)).toBeGreaterThan(energies[0])
        if (rig.id.startsWith("kirido-") && (rig.id.endsWith("-slash") || rig.id === "kirido-dodge")) {
            const variation = await render({ ...rig, seed: rig.seed + 1 })
            expect(variation.rows[index].rgba).not.toEqual(rows[index].rgba)
        }
        return
    }
    const diffs = rows.map((row, i) => row.rgba.reduce((sum, value, j) => sum + Math.abs(value - rows[(i + 1) % rows.length].rgba[j]), 0))
    expect(Math.min(...diffs)).toBeGreaterThan(0)
    expect(diffs.at(-1)!).toBeLessThan((2 * diffs.reduce((a, b) => a + b)) / diffs.length)
})
