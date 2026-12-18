import { describe, expect, it } from "vitest"
import { CreatureAttackDamage, effectiveAttackDamage } from "../../src/game/creature/components/CreatureAttackDamage"

describe("attack damage composition", () => {
    it("keeps fractional damage and only scales the subtotal once", () => {
        expect(effectiveAttackDamage(12.5, 0)).toBe(12.5)
        expect(effectiveAttackDamage(12.5, 30)).toBeCloseTo(16.25)
    })

    it.each([false, true])("replaces and removes independent sources (reverse: %s)", (reverse) => {
        const damage = new CreatureAttackDamage()
        damage.reset(100)
        const first = { flat: 50, percent: 30 }
        const second = { flat: 10, percent: 20 }
        for (const source of reverse ? [second, first] : [first, second]) damage.set(source, source)
        expect(damage.effective).toBe(240)
        damage.set(first, first)
        expect(damage.effective).toBe(240)
        damage.subtotal += 20
        damage.set(first, { flat: 20, percent: 10 })
        expect(damage.effective).toBe(195)
        damage.set(first, undefined)
        damage.set(first, undefined)
        expect(damage.effective).toBe(156)
        damage.reset(100)
        damage.set(second, undefined)
        expect(damage.effective).toBe(100)
    })
})
