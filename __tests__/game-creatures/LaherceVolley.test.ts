import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { LAHERCE_VOLLEY_ARROWS, LAHERCE_VOLLEY_SPREAD, laherceVolleyAngles } from "../../src/game/creature/classes/LaherceVolley"

const archerSource = readFileSync(join(process.cwd(), "src/game/creature/classes/Archer.ts"), "utf8")

describe("Laherce volley angles", () => {
    it("fires the configured number of arrows across the configured cone", () => {
        const angles = laherceVolleyAngles(0)
        expect(angles).toHaveLength(LAHERCE_VOLLEY_ARROWS)
        expect(Math.max(...angles) - Math.min(...angles)).toBeCloseTo(LAHERCE_VOLLEY_SPREAD)
    })

    it("is symmetric around the aim direction", () => {
        const base = -1.2
        const angles = laherceVolleyAngles(base)
        for (let index = 0; index < angles.length; index++) {
            expect(angles[index] - base).toBeCloseTo(base - angles[angles.length - 1 - index])
        }
    })

    it("handles degenerate counts", () => {
        expect(laherceVolleyAngles(0.5, 0)).toEqual([])
        expect(laherceVolleyAngles(0.5, 1)).toEqual([0.5])
    })
})

describe("Laherce volley source contract", () => {
    it("launches each arrow through the shared projectile lifecycle", () => {
        expect(archerSource).toContain("laherceVolleyAngles(baseAngle)")
        expect(archerSource).toContain("arrow.fireAtAngle(arrowAngle, this.x, this.y)")
        expect(archerSource).not.toContain("time.addEvent")
        expect(archerSource).not.toContain("arrow.fire =")
    })
})
