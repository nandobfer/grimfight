import { it, expect, vi } from "vitest"
import { duel } from "../support/abel"
import { absolutionRadius } from "../../src/game/creature/classes/AbelFormulas"
import { RNG } from "../../src/game/tools/RNG"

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

it.each([0,1])("rola uma vez, borda +%i, contato somente no principal", offset => {
    const {a,z,s,overlaps,clock} = duel()
    a.empowered = true
    z.health = 0
    a.landAttack()
    expect(a.empowered).toBe(true)
    z.health = 10000
    s.x = z.x + absolutionRadius + offset
    a.minDamageMultiplier = a.maxDamageMultiplier = 1
    a.health /= 2
    a.critChance = 50
    const chance = vi.spyOn(RNG,"chance").mockReturnValue(1)
    z.armor = s.armor = 0
    s.shield = 10
    const expected = (3.5*a.attackDamage + 2*a.abilityPower)*a.critDamageMultiplier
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
    expect(primary).toHaveBeenCalledWith(expected,a,"holy",true,true,"Absolvição","basic-attack")
    expect(secondary).toHaveBeenCalledTimes(offset ? 0 : 1)
    if (!offset) expect(secondary).toHaveBeenCalledWith(expected,a,"holy",true,true,"Absolvição")
    const remaining = s.health
    chance.mockReturnValue(99)
    expect(strike()).toBeCloseTo(a.attackDamage)
    chance.mockRestore()
    expect(s.health).toBe(remaining)
    expect(hit.mock.calls.map(([u])=>u)).toEqual([z,z])
    expect(primary.mock.calls.at(-1)?.[2]).toBe("normal")
    expect(overlaps).toHaveLength(0)
})
