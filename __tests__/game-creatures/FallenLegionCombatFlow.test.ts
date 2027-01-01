import { arena, feedback, legion } from "../support/legionArena"
import { expect, it, vi } from "vitest"
it.each(["attacking1", "attacking2"])("shows shield contact before steel and rise during %s recovery", (attack) => {
    const { u, t, scene, playAnimation, l } = arena()
    const events: string[] = []
    const take = vi.spyOn(t, "takeDamage")
    Object.assign(scene, { audioDirector: { emit: (key: string) => events.push(key) } })
    vi.spyOn(u, "getAttackingAnimation").mockReturnValue(attack)
    Object.assign(u, {
        anims: { get: () => undefined },
        setFrame: (name: string) => {
            expect(u.attacking).toBe(true)
            expect(take).toHaveBeenCalledOnce()
            events.push(name)
            return u
        },
    })
    u.mana = u.maxMana - u.manaPerAttack
    // Advance the cast while the attack still owns its recovery, before animator cleanup.
    u.once("animationcomplete", () => l.tick(65))
    u.combat.startAttack()
    const frames = u.animator.get(u.animator.keyFor("casting"))!.frames
    const contact = frames[0].textureFrame
    expect(typeof contact).toBe("string")
    expect(l.active).toBe(false)
    playAnimation(u)
    expect(events.slice(-4)).toEqual([contact, "legionSteel", "legionRise", frames[1].textureFrame])
    expect(take).toHaveBeenCalledOnce()
    expect(u.attacking).toBe(false)
    expect(l.active).toBe(true)
})

it("keeps a zero-time order locked through freeze and only hits the announced path", () => {
    const { u, t, enemy, l, cast, hit } = arena()
    t.setPosition(330, 224)
    const other = enemy(70, 224)
    let x = 1
    cast()
    Object.assign(u, { control: { legionAim: () => ({ x, y: 0 }), clearLine: () => true } })
    hit()
    const { angle, damage, elapsed } = l.state!
    expect(elapsed).toBe(0)
    expect(l.state?.phase).toBe("order")
    u.frozen = true
    x = -1
    u.armor += 10
    u.setPosition(210, 200)
    expect(l.state?.phase).toBe("waiting")
    u.frozen = false
    l.tick(legion.prepare)
    expect(l.state).toMatchObject({ phase: "march", angle, damage, x: 200, y: 200 })
    const hp = t.health, safe = other.health
    l.tick(legion.advance)
    expect(t.health).toBeLessThan(hp)
    expect(other.health).toBe(safe)
})

it.each(["power", "ally"])("previews the actual capped shield with %s", (source) => {
    const { u, cast } = arena()
    if (source === "power") u.attributes.power.subtotal += u.maxHealth
    else u.gainShield(u.maxHealth - 10)
    const before = u.shield
    const preview = u.getAbilityDescription()
    cast()
    expect(u.shield).toBeCloseTo(u.maxHealth)
    const text = `${u.shield - before} de proteção]`
    expect(preview).toContain(text)
    expect(u.getAbilityDescription()).toContain(text)
})

it("lands spear damage and feedback on a secondary victim only at basic impact", () => {
    const { u, t, scene, cast, enemy, playAnimation } = arena()
    t.setPosition(244, 200)
    const side = enemy(250, 224), outside = enemy(250, 320)
    const hp = side.health, untouched = outside.health
    cast()
    const { layers, particles } = feedback(scene)
    const fx = vi.spyOn(scene, "onHitFx")
    const credit = vi.fn()
    u.on("dealt-damage", credit)
    u.combat.startAttack()
    expect(side.health).toBe(hp)
    expect(fx).not.toHaveBeenCalled()
    playAnimation(u)
    const loss = hp - side.health
    expect(loss).toBeGreaterThan(0)
    expect(credit.mock.calls.find(([target]) => target === side)?.[1]).toBeCloseTo(loss)
    expect(layers.some(p => p.visible && p.value === String(Math.round(loss)) && Math.abs(p.x - side.x) <= 2 && p.y < side.y)).toBe(true)
    expect(particles).toHaveBeenCalledWith(scene, "bone", side.x, side.y, expect.any(Number))
    expect(fx).toHaveBeenCalledWith("normal", side.x, side.y, side)
    expect(outside.health).toBe(untouched)
    expect(fx.mock.calls.some(call => call[3] === outside)).toBe(false)
    vi.restoreAllMocks()
})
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
