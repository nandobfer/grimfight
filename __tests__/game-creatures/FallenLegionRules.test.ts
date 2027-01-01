import { it, expect } from "vitest"
import { initialRanks, legion, thrust, charge, shieldGrant } from "../../src/game/systems/FallenLegion/FallenLegionRules"
it.each([50, 100, 200])("uses the level base %i, including the boundary and unlimited reinforcement", (baseAbilityPower) => {
    const rank = (steps: number) => initialRanks({ baseAbilityPower, abilityPower: baseAbilityPower * (1 + steps * legion.step) })
    expect([rank(-1), rank(0), rank(0.999), rank(1), rank(200)]).toEqual([2, 2, 2, 4, 402])
})
it("uses current combat stats with diminishing overlap", () => {
    expect(thrust(35, 2)).toBeGreaterThan(thrust(35))
    expect(thrust(35, 2)).toBeLessThan(thrust(70))
    expect(charge({ armor: 20, attackDamage: 15 })).toBeGreaterThan(charge({ armor: 10, attackDamage: 15 }))
    expect(shieldGrant({ maxHealth: 500, abilityPower: 50 })).toBeGreaterThan(shieldGrant({ maxHealth: 400, abilityPower: 50 }))
})
