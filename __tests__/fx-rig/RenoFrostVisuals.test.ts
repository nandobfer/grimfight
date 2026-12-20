import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { render } from "../../scripts/fx-rig/render"

it.each(["charge", "release", "lance", "impact"])("keeps the %s readable at the decisive frame", async (phase) => {
    const rig = effects.find((e) => e.id === `reno-frost-${phase}`)!
    const { rows } = await render(rig)
    const width = rig.width * rig.resolution
    const alpha = (i: number, x: number, y: number) =>
        rows[i].rgba[3 + 4 * ((rig.height * rig.anchor.y + y) * rig.resolution * width + (rig.width * rig.anchor.x + x) * rig.resolution)]
    if (phase === "lance") {
        expect(rig.orientation).toBe("right")
        for (const i of rows.keys()) {
            expect(alpha(i, 13, 0)).toBeGreaterThan(150)
            expect(alpha(i, 16, 0)).toBe(0)
            expect(alpha(i, -28, 0)).toBeGreaterThan(100)
        }
    } else if (phase === "charge") {
        for (const i of rows.keys()) {
            expect(alpha(i, 18, 0)).toBeGreaterThan(150)
            expect(alpha(i, 0, -8)).toBeLessThan(60)
        }
    } else {
        expect(alpha(0, 0, 0)).toBeGreaterThan(200)
        expect(alpha(rows.length - 1, 0, 0)).toBeLessThan(45)
    }
    if (rig.clip.loop) {
        const changes = rows.map(({ rgba }, i) => {
            const next = rows[(i + 1) % rows.length].rgba
            let sum = 0
            for (let j = 3; j < rgba.length; j += 4) sum += Math.abs(next[j] - rgba[j])
            return sum
        })
        expect(Math.min(...changes)).toBeGreaterThan(0)
        expect(changes.at(-1)).toBeLessThan(2 * Math.max(...changes.slice(0, -1)))
    }
})
