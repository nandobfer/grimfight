import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render, checkAtlas } from "../../scripts/fx-rig/render"
import { soritaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { soritaDicePips, SORITA_DIE_FACES } from "../../src/game/creature/classes/SoritaDice"

it.each(Array.from({ length: SORITA_DIE_FACES }, (_, i) => i + 1))(
    "renders isolated cavities and the right material for face %i",
    async (face) => {
        const id = `sorita-dice-${face}`
        expect(soritaVisuals[face - 1].id).toBe(id)
        const rig = effects.find((r) => r.id === id)!
        const atlas = await render(rig),
            repeat = await render(rig)
        await checkAtlas(`public/assets/particles/rig/${id}`, atlas)
        expect(atlas.rgba.equals(repeat.rgba)).toBe(true)
        expect(atlas.json.clips.play.duration).toBeCloseTo(1060)
        expect(atlas.json.meta.uniqueFrames).toBeLessThan(rig.clip.count)
        const read = atlas.rows[Math.floor(rig.clip.count / 2)].rgba
        for (const i of [0, Math.floor(rig.clip.count * 0.2), rig.clip.count - 1]) expect(read.equals(atlas.rows[i].rgba)).toBe(false)
        const pixel = (x: number, y: number) => {
            const r = rig.resolution
            const offset = 4 * (Math.floor((rig.height / 2 + y) * r) * rig.width * r + Math.floor((rig.width / 2 + x) * r))
            return Array.from(read.subarray(offset, offset + 4))
        }
        const points = soritaDicePips(face)
        let dark = 0
        for (const x of [-0.6, 0, 0.6])
            for (const y of [-0.6, 0, 0.6]) {
                const [red, , , alpha] = pixel((x - y) * 7.55, (x + y) * 5.1)
                expect(alpha).toBe(255)
                expect(red < 110).toBe(points.some((p) => p.x === x && p.y === y))
                if (red < 110) dark++
            }
        expect(dark).toBe(face)
        expect(pixel(0, -24)[2] > 190).toBe(face === 6)
        expect(pixel(8, 12)[2] < 100).toBe(face === 6)
    },
)
