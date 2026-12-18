import { expect, it } from "vitest"
import { FinalStatMultiplier, effectiveStat } from "../../src/game/creature/components/FinalStatMultiplier"

it("replaces a source without discarding external gains and invalidates old removals on reset", () => {
    const stat = new FinalStatMultiplier()
    stat.reset(75)
    stat.set("a", { flat: 10, percent: 15 })
    stat.set("b", { flat: 20, percent: 5 })
    stat.subtotal += 2.5
    stat.set("a", { flat: 5, percent: 25 })
    expect(stat.effective).toBeCloseTo(102.5 * 1.3)
    stat.set("b", undefined)
    expect(stat.effective).toBeCloseTo(82.5 * 1.25)
    stat.reset(50)
    stat.set("a", undefined)
    expect(stat.effective).toBe(50)
    expect(effectiveStat(0, 80)).toBe(0)
})
