import { arena, legion } from "../support/legionArena"
import { expect, it, vi } from "vitest"
it("tracks only the actual grant, crosses all stages and preserves external shields", () => {
    const { u, l, hit, cast } = arena(),
        broken = vi.fn()
    u.on("shield-broken", broken)
    u.gainShield(20)
    cast()
    const initial = l.state!.left
    expect(l.state?.count).toBe(2)
    u.gainShield(15)
    u.loseShield(10)
    for (const n of [4, 6, 8]) {
        hit(initial / 4)
        expect(l.state?.count).toBe(n)
    }
    hit(initial / 4)
    expect(u.shield).toBe(25)
    expect(broken).not.toHaveBeenCalled()
    expect(l.state?.phase).toBe("order")
    hit()
    expect(broken).toHaveBeenCalledOnce()
    l.tick(legion.prepare)
    expect(l.state?.phase).toBe("march")
    l.tick(legion.advance)
    expect(u.manaLocked).toBe(false)
    cast()
    expect(l.state?.count).toBe(2)
})
it("does not grant a retroactive thrust on the mana-filling attack", () => {
    const { u, t } = arena()
    const take = vi.spyOn(t, "takeDamage")
    u.mana = u.maxMana - u.manaPerAttack
    u.landAttack()
    expect(take).toHaveBeenCalledTimes(1)
    expect(u.manaLocked).toBe(true)
    u.landAttack()
    expect(take).toHaveBeenCalledTimes(3)
    expect(take.mock.calls[2].slice(1, 4)).toEqual([u, "normal", false])
})
it("tracks the cast through AP changes and never resurrects cancelled protection", () => {
    const { u, l, cast, hit } = arena()
    u.target = undefined
    cast()
    hit(u.shield * 0.6)
    const before = l.state!
    u.attributes.power.subtotal += u.baseAbilityPower
    expect(before.count).toBe(6)
    expect(u.getAbilityDescription()).toContain("Em formação: 6")
    u.gainShield(17)
    u.gainMana(u.maxMana)
    expect(u.castAbility()).toBe(false)
    expect(l.state).toBe(before)
    const broken = vi.fn()
    u.on("shield-broken", broken)
    l.clear()
    expect(u.shield).toBeCloseTo(17)
    expect(broken).not.toHaveBeenCalled()
})
it("accepts a hostile minion outside the main list but ignores one behind the line", () => {
    const { u, t, l, cast, hit } = arena()
    const other = arena().t
    t.setPosition(255, 200)
    other.setPosition(160, 200)
    const group = u.getEnemyTeam()
    vi.spyOn(group, "getChildren").mockImplementation((include) => (include ? [t, other] : [other]))
    const damage = vi.spyOn(t, "takeDamage"),
        behind = vi.spyOn(other, "takeDamage")
    cast()
    hit()
    l.tick(legion.prepare + legion.advance)
    expect(damage).toHaveBeenCalledOnce()
    expect(damage.mock.calls[0].slice(1, 4)).toEqual([u, "normal", false])
    expect(behind).not.toHaveBeenCalled()
})
