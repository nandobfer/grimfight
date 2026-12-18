import { expect, it } from "vitest"
import { poisonAttack } from "../../assets-src/fx/poison-attack/poison-attack.fx"
import { poisonHit } from "../../assets-src/fx/poison-hit/poison-hit.fx"
import { bubble, drop, filament, poison, spray, vapor } from "../../assets-src/fx/parts/poison"
import { render } from "../../scripts/fx-rig/render"
import { effects } from "../../scripts/fx-rig/effects"

it.each([drop, bubble, vapor, (reach: number) => spray(3, reach, 7), (length: number) => filament(length, 2)])(
    "uses the authored shape and motion parameter deterministically", part => {
        const draw = (value: number) => part(value)(.42, () => .5, poison)
        expect(draw(.25)).toMatch(/<(path|g|ellipse)/)
        expect(draw(.25)).toEqual(draw(.25))
        expect(draw(.25)).not.toEqual(draw(.7))
    },
)

it("shows a compact immediate pop inside the taller, longer application", async () => {
    const [attack, hit] = await Promise.all([poisonAttack, poisonHit].map(async rig => {
        expect(effects).toContain(rig)
        expect(rig.clip.loop).toBe(false)
        const { rows } = await render(rig)
        const { width, height, resolution } = rig
        const center = (height * resolution / 2 * width * resolution + width * resolution / 2) * 4
        expect(rows[0].rgba[center + 3]).toBeGreaterThan(128)
        for (const { rect } of rows) {
            expect(Math.min(rect.x, rect.y, width * resolution - rect.x - rect.width, height * resolution - rect.y - rect.height)).toBeGreaterThan(0)
        }
        return {
            duration: rig.clip.count / rig.clip.fps,
            height: Math.max(...rows.map(row => row.rect.height)) / resolution,
            area: Math.max(...rows.map(row => row.rect.width * row.rect.height)) / resolution ** 2,
        }
    }))
    expect(hit.duration).toBeLessThan(attack.duration)
    expect(hit.height).toBeLessThan(attack.height)
    expect(hit.area).toBeLessThan(attack.area)
})
