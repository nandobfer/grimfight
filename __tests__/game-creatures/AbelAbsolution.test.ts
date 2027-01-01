import { it, expect, vi } from "vitest"
import { duel } from "../support/abel"
import { absolution, absolutionRadius, absolutionScaling } from "../../src/game/creature/classes/AbelFormulas"
import { RNG } from "../../src/game/tools/RNG"
import { LichBane } from "../../src/game/systems/Items/artifact/LichBane"

it.each([true,false])("Lich Bane: alvo morreu antes do contato: %s", alreadyDead => {
    const { a, z, s, until } = duel()
    new LichBane(a.scene, undefined, true).applyModifier(a)
    a.gainMana(a.maxMana)
    until(() => !a.casting)
    expect(a.pendingAttackBonuses.size).toBe(1)
    z.health = alreadyDead ? 0 : 1
    s.x = z.x + 64
    const main = vi.spyOn(z,"takeDamage"), area = vi.spyOn(s,"takeDamage")
    const onHit = vi.spyOn(a,"onHit")
    a.landAttack()
    expect(a.empowered).toBe(alreadyDead)
    expect(a.pendingAttackBonuses.size).toBe(Number(alreadyDead))
    expect(onHit).not.toHaveBeenCalled()
    if (alreadyDead) {
        expect(main).not.toHaveBeenCalled()
        expect(area).not.toHaveBeenCalled()
    } else {
        expect(z.health).toBeLessThanOrEqual(0)
        expect(main).toHaveBeenCalledOnce()
        expect(main.mock.calls[0][2]).toBe("dark")
        expect(area).toHaveBeenCalledOnce()
        expect(area.mock.calls[0][2]).toBe("holy")
    }
})

it("o contato que completa a mana leva a uma Absolvição e depois a outro básico", () => {
    const { a, z, s, until } = duel()
    a.manaPerSecond = 0
    a.mana = a.maxMana - a.manaPerAttack
    const order: string[] = []
    a.on("cast", () => order.push("Penitência"))
    a.on("afterAttack", () => order.push("contato"))
    const main = vi.spyOn(z, "takeDamage"), area = vi.spyOn(s, "takeDamage")
    until(() => main.mock.calls.length === 3)
    expect(main.mock.calls.map(call => call[2])).toEqual(["normal","holy","normal"])
    expect(area).toHaveBeenCalledOnce()
    expect(order).toEqual(["contato","Penitência","contato","contato"])
    expect(a.empowered).toBe(false)
})

it("a descrição mostra os coeficientes e o dano de Absolvição com Martírio", () => {
    const { a } = duel()
    for (const hp of [a.maxHealth, 1]) {
        a.health = hp
        const description = a.getAbilityDescription()
        expect(description).toContain(`${Math.round(absolution(a.attackDamage, a.abilityPower))} de dano Holy`)
        expect(description).toContain(`[error.main:${absolutionScaling.attackDamage * 100}% AD]`)
        expect(description).toContain(`[info.main:${absolutionScaling.abilityPower * 100}% AP]`)
    }
})

it.each([
    { offset: 0, crit: true },
    { offset: 1, crit: true },
    { offset: 0, crit: false },
])("rola uma vez, borda +$offset, crítico=$crit, contato somente no principal", ({ offset, crit }) => {
    const {a,z,s,overlaps,clock} = duel()
    a.empowered = true
    z.health = 0
    a.landAttack()
    expect(a.empowered).toBe(true)
    z.health = 10000
    s.x = z.x + absolutionRadius + offset
    a.minDamageMultiplier = a.maxDamageMultiplier = 1
    a.health = crit ? a.maxHealth / 2 : 1
    a.critChance = 50
    const chance = vi.spyOn(RNG,"chance").mockReturnValue(crit ? 1 : 99)
    z.armor = s.armor = 0
    s.shield = 10
    const expected = absolution(a.attackDamage, a.abilityPower) * (crit ? a.critDamageMultiplier : 1)
    const roll = vi.spyOn(a, "calculateDamage")
    const primary = vi.spyOn(z,"takeDamage"), secondary = vi.spyOn(s,"takeDamage")
    const hit = vi.spyOn(a,"onHit")
    const after = vi.fn()
    a.on("afterAttack",after)
    const strike = () => {
        const impact = a.getAttackAnimationImpactFrame(a.getAttackingAnimation())
        const before = z.health
        a.startAttack()
        for(let i=0;i<200 && a.attacking;i++){
            if(clock.state.currentFrame.index < impact) expect(z.health).toBe(before)
            clock.step(10)
        }
        expect(a.attacking).toBe(false)
        return before-z.health
    }
    const hp = s.health
    expect(strike()).toBeCloseTo(expected)
    expect(hp-s.health).toBeCloseTo(offset ? 0 : expected-10)
    expect(a.empowered).toBe(false)
    expect(roll).toHaveBeenCalledTimes(1)
    expect(hit).toHaveBeenCalledTimes(1)
    expect(after).toHaveBeenCalledExactlyOnceWith(z)
    expect(primary).toHaveBeenCalledWith(expected,a,"holy",crit,true,"Absolvição","basic-attack")
    expect(secondary).toHaveBeenCalledTimes(offset ? 0 : 1)
    if (!offset) expect(secondary).toHaveBeenCalledWith(expected,a,"holy",crit,true,"Absolvição")
    const remaining = s.health
    chance.mockReturnValue(99)
    expect(strike()).toBeCloseTo(a.attackDamage)
    chance.mockRestore()
    expect(s.health).toBe(remaining)
    expect(hit.mock.calls.map(([u])=>u)).toEqual([z,z])
    expect(primary.mock.calls.at(-1)?.[2]).toBe("normal")
    expect(overlaps).toHaveLength(0)
})
