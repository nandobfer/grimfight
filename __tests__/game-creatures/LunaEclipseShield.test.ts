import { expect, it, vi } from "vitest"
import { eclipseArena } from "../support/lunaArena"
import { ECLIPSE_SHIELD_DURATION_MS as duration, moonPower } from "../../src/game/creature/classes/luna/LunaAspects"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"

it.each([1, 2])("expires once on the combat clock at speed %s", (speed) => {
    const { u, clock, advance, cast } = eclipseArena()
    const broken = vi.fn()
    u.on("shield-broken", broken)
    const gained = cast()
    expect(gained).toBe(moonPower(u.abilityPower))
    const hp = u.health
    clock.setSpeed(speed)
    advance((duration - 1) / speed)
    advance(0)
    expect(u.shield).toBe(gained)
    advance(1 / speed)
    expect([u.shield, u.health, u.mana]).toEqual([0, hp, 0])
    advance(duration)
    expect(broken).toHaveBeenCalledOnce()
})

it.each(["before", "after"])("expires only the unabsorbed part with external shield %s", (when) => {
    const { u, t, advance, cast } = eclipseArena()
    const broken = vi.fn()
    u.on("shield-broken", broken)
    if (when === "before") u.gainShield(40)
    const gained = cast()
    if (when === "after") u.gainShield(40)
    u.takeDamage(gained / 2, t, "true")
    advance(duration + 1)
    expect(u.shield).toBe(40)
    expect(broken).not.toHaveBeenCalled()
    expect(LunaProtection.live.has(u)).toBe(false)
})

it("does not remove a replacement shield after absorption or direct loss", () => {
    const { u, t, advance, cast } = eclipseArena()
    u.gainShield(20)
    const gained = cast()
    u.loseShield(gained / 2)
    u.takeDamage(gained / 2, t, "true")
    u.gainShield(35)
    advance(duration)
    expect(u.shield).toBe(55)
})

it("discards stale layers before a new grant after stat recomposition", () => {
    const { u, advance, cast } = eclipseArena()
    cast()
    u.calculateStats()
    expect(u.shield).toBe(0)
    u.gainShield(30)
    advance(duration)
    expect(u.shield).toBe(30)
    expect(LunaProtection.live.has(u)).toBe(false)
})

it("records only the actual grant and cannot renew at the cap", () => {
    const { u, advance, cast } = eclipseArena()
    u.gainShield(u.maxHealth - 5)
    expect(cast()).toBe(5)
    advance(duration / 2)
    expect(cast()).toBe(0)
    advance(duration / 2)
    expect(u.shield).toBe(u.maxHealth - 5)
})

it.each([0, 0.5, 1.5])("consumes oldest first across independent deadlines (damage x%s)", (ratio) => {
    const { u, t, advance, cast } = eclipseArena()
    const first = cast()
    advance(duration / 2)
    const second = cast()
    if (ratio) u.takeDamage(first * ratio, t, "true")
    advance(duration / 2)
    expect(u.shield).toBe(second - Math.max(0, first * (ratio - 1)))
    advance(duration / 2)
    expect(u.shield).toBe(0)
})

it("expires multiple layers in the same frame independently of the sprite", () => {
    const { u, advance, cast } = eclipseArena()
    cast()
    advance(10)
    cast()
    LunaProtection.live.get(u)!.destroy()
    advance(duration)
    expect(u.shield).toBe(0)
})

it.each(["died", "destroy", "shutdown", "gamestate", "absorbed", "expired"])("releases subscriptions on %s", (event) => {
    const { scene, u, t, cast, advance } = eclipseArena()
    const counts = () => [
        scene.events.listenerCount("preupdate"),
        scene.events.listenerCount("postupdate"),
        u.listenerCount("shield-absorbed"),
    ]
    const before = counts()
    const granted = cast()
    expect(scene.events.listenerCount("preupdate")).toBe(before[0] + 1)
    if (event === "expired") advance(duration)
    else if (event === "absorbed") u.takeDamage(granted, t, "true")
    else if (event === "shutdown" || event === "gamestate") scene.events.emit(event, "idle")
    else u.emit(event)
    expect(counts()).toEqual(before)
    const left = u.shield
    advance(duration)
    expect(u.shield).toBe(left)
})
