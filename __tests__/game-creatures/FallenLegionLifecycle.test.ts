import { arena, legion } from "../support/legionArena"
import { expect, it } from "vitest"
it.each(["died", "disengaged", "destroy"])("releases the cast on %s", (event) => {
    const { u, l, cast, hit } = arena()
    cast()
    hit()
    expect(l.state?.count).toBe(8)
    u.emit(event)
    l.tick(legion.prepare)
    expect(l.state).toBeUndefined()
    expect(u.manaLocked).toBe(false)
    expect(u.listenerCount("shield-absorbed")).toBe(0)
})
it("holds full mana until shield room exists and waits for thaw on direct break", () => {
    const { u, l, cast, hit } = arena()
    u.gainShield(u.maxHealth)
    cast()
    expect(u.mana).toBe(u.maxMana)
    u.loseShield(20)
    u.regenMana(1)
    u.frozen = true
    hit(20)
    l.tick(legion.prepare)
    expect(l.state?.phase).toBe("waiting")
    u.frozen = false
    l.tick(1)
    expect(l.state?.phase).toBe("order")
})
it("never activates in idle or strikes while disarmed", () => {
    const { u, scene, cast, l, t } = arena()
    scene.state = "idle"
    expect(u.castAbility()).toBe(false)
    scene.state = "fighting"
    cast()
    expect(l.active).toBe(true)
    u.attackLocked = true
    const hp = t.health
    u.landAttack()
    expect(t.health).toBe(hp)
    expect(l.state?.stab).toBe(0)
})
