import { describe, expect, it } from "vitest"
import { resolveBanguelaOrbTarget } from "../../src/game/creature/classes/BanguelaOrbs"

describe("Banguela flaming orbs launch", () => {
    it("releases the orb when there is no target", () => {
        expect(resolveBanguelaOrbTarget(true, undefined)).toBeUndefined()
        expect(resolveBanguelaOrbTarget(true, null)).toBeUndefined()
    })

    it("releases the orb when the target is no longer active", () => {
        expect(resolveBanguelaOrbTarget(true, { active: false })).toBeUndefined()
    })

    it("releases the orb when Banguela is no longer active", () => {
        expect(resolveBanguelaOrbTarget(false, { active: true })).toBeUndefined()
    })

    it("fires at the current target while both are active", () => {
        const target = { active: true }
        expect(resolveBanguelaOrbTarget(true, target)).toBe(target)
    })
})
