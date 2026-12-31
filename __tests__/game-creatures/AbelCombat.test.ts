import { it, expect, vi } from "vitest"
import { arena } from "../support/abel"
import { HolyTrait } from "../../src/game/systems/Traits/HolyTrait"

it("Holy resolve depois de Penitência e converte uma única vez", () => {
    const {a} = arena()
    const holy = new HolyTrait(["abel","melo"])
    holy.activeStage = 2
    holy.activeComp.add("abel")
    holy.applyModifier(a)
    const cast = vi.fn()
    a.on("cast",cast)
    a.gainMana(a.maxMana)
    expect(cast).toHaveBeenCalledOnce()
    const cost = a.maxHealth - a.health
    expect(a.shield).toBeCloseTo(a.shieldGrant(cost * (1 + holy.stages.get(2)!.healingFactor)))
})

it("sacrifica antes de proteger, sem ferir o escudo anterior", () => {
    const {a} = arena()
    a.shield = 800
    a.gainMana(a.maxMana)
    expect(a.health).toBe(440)
    expect(a.abilityPower).toBeCloseTo(60)
    expect(a.shield).toBeCloseTo(943)
    expect(a.empowered).toBe(true)
    a.health = 1
    a.emit("animationcomplete")
    expect(a.castAbility()).toBe(true)
    expect(a.health).toBe(1)
    expect(a.shield).toBeCloseTo(943)
})
it("converte o valor integral e mantém a fonte sem disparar healed", () => {
    const {a,b} = arena()
    const healed = vi.fn(), shield = vi.fn()
    a.on("healed", healed).on("gain-shield", shield)
    a.heal(1000,{healer:b,source:"Trait: Holy"})
    expect(healed).not.toHaveBeenCalled()
    expect(shield).toHaveBeenCalledWith(1250,b)
    a.health /= 2
    a.addStatValue("abilityPower", 50)
    expect(a.abilityPower).toBe(150)
    a.heal(100)
    expect(a.shield).toBe(1425)
    b.gainShield(b.maxHealth * 3)
    expect(b.shield).toBe(b.maxHealth)
})
