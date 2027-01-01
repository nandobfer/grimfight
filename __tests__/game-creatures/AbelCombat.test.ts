import { it, expect, vi } from "vitest"
import { arena, duel } from "../support/abel"
import { sacrifice } from "../../src/game/creature/classes/AbelFormulas"
import { HolyTrait } from "../../src/game/systems/Traits/HolyTrait"
import { Bluebuff } from "../../src/game/systems/Items/completed/Bluebuff"

it("conjura em duas barras naturais antes de repetir o básico contra o mesmo alvo", () => {
    const { a, z, scene, until, step } = duel()
    const cast = vi.fn(), published = vi.fn(), contact = vi.fn()
    a.on("cast", cast).on("afterAttack", contact)
    scene.events.on("creature-cast", published)
    expect(a.mana).toBe(0)
    for (const cycle of [1, 2]) {
        until(() => a.mana === a.maxMana)
        expect(a.attacking).toBe(true)
        const hp = a.health, shield = a.shield
        const hits = contact.mock.calls.length
        until(() => a.casting || contact.mock.calls.length > hits + 1)
        expect(a.casting, `mana ${a.mana}/${a.maxMana}; contatos extras: ${contact.mock.calls.length - hits}`).toBe(true)
        expect(a.attacking).toBe(false)
        expect(a.mana).toBe(0)
        expect(a.health).toBeCloseTo(hp - sacrifice(hp, a.maxHealth))
        expect(a.shield).toBeCloseTo(shield + a.shieldGrant(hp - a.health))
        expect(a.empowered).toBe(true)
        expect(cast).toHaveBeenCalledTimes(cycle)
        expect(published).toHaveBeenCalledTimes(cycle)
        until(() => !a.empowered)
        expect(a.target).toBe(z)
        step()
    }
})

it.each(["regeneração","impacto","golpe recebido"])("preserva o ataque que enche a barra por %s", source => {
    const { a, z, step, until } = duel()
    new Bluebuff(a.scene, undefined, true).applyModifier(a)
    a.attackSpeed *= 2
    const events: string[] = []
    a.on("afterAttack", () => events.push("impacto"))
    a.on("animationcomplete", () => events.push("fim"))
    a.on("cast", () => events.push("cast"))
    step()
    expect(a.attacking).toBe(true)
    if (source === "regeneração") {
        a.mana = a.maxMana - a.manaPerSecond * .01
        step()
    } else if (source === "impacto") {
        a.manaPerSecond = 0
        a.mana = a.maxMana - a.manaPerAttack
        until(() => events.length > 0)
    } else {
        a.mana = a.maxMana - a.manaOnHit
        z.onHit(a)
    }
    expect(a.mana).toBe(a.maxMana)
    expect(a.attacking).toBe(true)
    until(() => a.casting)
    expect(events).toEqual(["impacto", "fim", "cast"])
})

it("preserva mana enquanto congelado ou bloqueado e ainda permite básicos sob bloqueio de mana", () => {
    const { a, step, until } = duel()
    a.mana = a.maxMana
    a.frozen = true
    step()
    expect(a.mana).toBe(a.maxMana)
    a.frozen = false
    a.manaLocked = true
    step()
    expect(a.attacking).toBe(true)
    expect(a.mana).toBe(a.maxMana)
    a.manaLocked = false
    until(() => a.casting)
    expect(a.mana).toBe(0)
})

it.each(["morte", "fim da batalha"])("descarta a oportunidade de conjurar após %s", reason => {
    const { a, step, clock } = duel()
    const cast = vi.fn()
    a.on("cast", cast)
    step()
    a.gainMana(a.maxMana)
    if (reason === "morte") a.die()
    else a.scene.state = "idle"
    clock.step(2000)
    step()
    expect(cast).not.toHaveBeenCalled()
    expect(a.empowered).toBe(false)
})

it("Holy resolve depois de Penitência e converte uma única vez", () => {
    const {a,step} = duel()
    const holy = new HolyTrait(["abel","melo"])
    holy.activeStage = 2
    holy.activeComp.add("abel")
    holy.applyModifier(a)
    const cast = vi.fn()
    a.on("cast",cast)
    a.mana = a.maxMana
    step()
    expect(cast).toHaveBeenCalledOnce()
    const cost = a.maxHealth - a.health
    expect(a.shield).toBeCloseTo(a.shieldGrant(cost * (1 + holy.stages.get(2)!.healingFactor)))
})

it("Penitência com vida insuficiente protege só os PV sacrificados com o AP atualizado", () => {
    const { a } = arena()
    a.health = 10
    const hp = a.health, ap = a.abilityPower, shield = a.shield
    a.gainMana(a.maxMana)
    expect(a.mana).toBe(0)
    expect(a.health).toBe(1)
    expect(a.abilityPower).toBeGreaterThan(ap)
    expect(a.shield - shield).toBeCloseTo(a.shieldGrant(hp - 1), 8)
    expect(a.empowered).toBe(true)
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
