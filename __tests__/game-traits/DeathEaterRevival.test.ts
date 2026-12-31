import { it,expect } from "vitest"
import { arena } from "../support/abel"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"

it.each([2,4,6,8])("retorna com um PV e amplifica só após o bônus, estágio %i", n => {
    const {a,frame} = arena()
    const t = new DeathEaterTrait(["abel"])
    t.activeStage = n
    const v = t.stages.get(n)!
    t.applyModifier(a)
    a.health = 0
    a.die()
    frame(1001)
    expect(a.health).toBe(1)
    expect(a.attributes.power.effective).toBeCloseTo(a.baseAbilityPower*(1+v.statsMultiplier))
    expect(a.shield).toBeCloseTo(a.shieldGrant(a.maxHealth*v.hpMultiplier))
    const power = a.attributes.power.effective
    Object.assign(a.team, {activeTraits:[t]})
    a.refreshStats()
    a.refreshStats()
    expect(a.attributes.power.effective).toBeCloseTo(power)
    a.health = 0
    a.die()
    frame(1001)
    expect(a.active).toBe(false)
    expect(a.attributes.power.subtotal).toBeCloseTo(a.baseAbilityPower)
    expect(a.attributes.damage.subtotal).toBeCloseTo(a.baseAttackDamage)
})
