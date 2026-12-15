import { describe, expect, it } from "vitest"
import { isWithinRange, pickTargetByDistance, TargetCandidate } from "../../src/game/creature/TargetDistance"

const unit = (x: number, y: number, extra: Partial<TargetCandidate> = {}) => ({ x, y, active: true, canBeTargeted: true, ...extra })

describe("isWithinRange", () => {
    it("matches distances up to the range, inclusive, like the old distance comparison", () => {
        expect(isWithinRange(0, 0, 3, 4, 5)).toBe(true)
        expect(isWithinRange(0, 0, 3, 4, 4.999)).toBe(false)
        expect(isWithinRange(10, 10, 10, 10, 0)).toBe(true)
    })

    it("never matches a negative or invalid range", () => {
        expect(isWithinRange(0, 0, 0, 0, -1)).toBe(false)
        expect(isWithinRange(0, 0, 0, 0, Number.NaN)).toBe(false)
    })
})

describe("pickTargetByDistance", () => {
    it("picks the closest active, targetable unit across the team and its minions", () => {
        const far = unit(100, 0)
        const dead = unit(1, 0, { active: false })
        const hidden = unit(2, 0, { canBeTargeted: false })
        const minion = unit(10, 0)
        expect(pickTargetByDistance(0, 0, [far, dead, hidden], [minion], true)).toBe(minion)
        expect(pickTargetByDistance(0, 0, [far, dead, hidden], [minion], false)).toBe(far)
    })

    it("keeps the earlier unit on ties, team before minions", () => {
        const first = unit(10, 0)
        const second = unit(-10, 0)
        const minion = unit(0, 10)
        expect(pickTargetByDistance(0, 0, [first, second], [minion], true)).toBe(first)
        expect(pickTargetByDistance(0, 0, [first, second], [minion], false)).toBe(first)
    })

    it("returns undefined when nobody can be targeted", () => {
        expect(pickTargetByDistance(0, 0, [unit(1, 1, { active: false })], undefined, true)).toBeUndefined()
        expect(pickTargetByDistance(0, 0, [], [], true)).toBeUndefined()
    })
})
