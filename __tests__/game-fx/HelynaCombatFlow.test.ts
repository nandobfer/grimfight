import { natureArena } from "../support/natureArena"
import { expect, it, vi } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import {
    HELYNA_RAKE_DURATION_MS,
    HELYNA_TRANSFORMATION_DURATION_MS,
    getHelynaRakeTickCount,
    calculateHelynaRakeTotalDamage,
} from "../../src/game/creature/classes/HelynaForms"
import { Heal } from "../../src/game/fx/Heal"
import { DruidMistFx } from "../../src/game/fx/DruidMistFx"
import { RakeBiteFx } from "../../src/game/fx/RakeBiteFx"
import { EventEmitter } from "node:events"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"

it.each(["refresh", "state", "destroy"])("creates one mist, cancels transformation on %s", (end) => {
    const { hero, scene, frame } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    const mist = vi.spyOn(DruidMistFx.prototype, "initAnimation")
    vi.spyOn(hero, "getPlacement").mockReturnValue("middle")
    const ratio = hero.health / hero.maxHealth
    hero.castAbility()
    expect(hero.health / hero.maxHealth).toBeCloseTo(ratio)
    // The leap has a separate state listener until its movement tween completes.
    const transformListener = Reflect.get(hero, "stopTransformationOnStateChange")
    expect(events.listeners("gamestate")).toContain(transformListener)
    const back = vi.spyOn(hero as unknown as { returnToHuman(): void }, "returnToHuman")
    if (end === "refresh") hero.refreshStats()
    else if (end === "destroy") hero.emit("destroy")
    else events.emit("gamestate", "idle")
    if (end !== "destroy") expect(hero.druidForm).toBe("human")
    expect(events.listeners("gamestate")).not.toContain(transformListener)
    back.mockClear()
    events.emit("gamestate", "idle")
    hero.setActive(false)
    frame(HELYNA_TRANSFORMATION_DURATION_MS)
    expect(back).not.toHaveBeenCalled()
    expect(mist).toHaveBeenCalledOnce()
})

it("launches one green arrow after returning", () => {
    const { hero, victim } = natureArena()
    vi.spyOn(hero, "getPlacement").mockReturnValue("front")
    hero.castAbility()
    Reflect.get(hero, "returnToHuman").call(hero)
    const fire = vi.spyOn(Arrow.prototype, "fire")
    const tint = vi.fn()
    Object.assign(Arrow.prototype, { setTint: tint })
    try {
        hero.landAttack()
        expect(fire).toHaveBeenCalledExactlyOnceWith(victim)
        expect(tint).toHaveBeenCalledWith(0x00ff00)
    } finally {
        Reflect.deleteProperty(Arrow.prototype, "setTint")
    }
})

it.each([0, 1, 2])("distributes both blooms among %i wounded allies", (count) => {
    const { hero, scene, addPlayer } = natureArena()
    const rock = addPlayer(CharacterRegistry.create("rokmora", scene, "r"))
    vi.spyOn(hero, "getPlacement").mockReturnValue("back")
    const allies = [hero, rock]
    const heals = allies.map((a, i) => {
        a.health = a.maxHealth * (i < count ? 0.3 : 1)
        return vi.spyOn(a, "heal")
    })
    const fx = vi.spyOn(Heal.prototype, "initAnimation")
    hero.castAbility()
    expect(fx).toHaveBeenCalledTimes(count ? 2 : 0)
    allies.forEach((a, i) => {
        const n = i < count ? 2 / count : 0
        expect(heals[i]).toHaveBeenCalledTimes(n)
        expect(a.statusEffects.size).toBe(n)
        for (const hot of a.statusEffects) hot.update(hot.duration)
        if (n) expect(heals[i]).toHaveBeenCalledWith(expect.any(Number), { healer: hero, source: "Rejuvenation" })
    })
    for (const a of allies) a.health = a.maxHealth / 2
    fx.mockClear()
    Reflect.get(rock, "emitChaliceAura").call(rock)
    expect(fx).toHaveBeenCalledTimes(2)
    expect(heals[0].mock.calls.at(-1)?.[0]).toBe(heals[1].mock.calls.at(-1)?.[0])
})

it("pounces without damage and leaves one independent bleed after returning", () => {
    const { hero, victim, frame } = natureArena()
    vi.spyOn(hero, "getPlacement").mockReturnValue("middle")
    const hit = vi.spyOn(victim, "takeDamage")
    const bite = vi.spyOn(RakeBiteFx.prototype, "initAnimation")
    hero.castAbility()
    expect(hero.druidForm).toBe("cat")
    const rake = Reflect.get(hero, "castRake").bind(hero)
    const range = vi.spyOn(hero, "isInAttackRange").mockReturnValue(false)
    rake()
    range.mockReturnValue(true)
    victim.setActive(false)
    rake()
    victim.setActive(true)
    hero.energy = 0
    rake()
    expect(victim.statusEffects.size).toBe(0)
    hero.energy = hero.maxEnergy
    const total = calculateHelynaRakeTotalDamage(hero.attackDamage)
    vi.spyOn(hero, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    victim.health = victim.maxHealth = 10000
    // Keep the real Helyna.update and victim status tick, without basic attacks.
    vi.spyOn(hero, "withTargetUpdate").mockImplementation(() => {})
    vi.spyOn(victim, "withTargetUpdate").mockImplementation(() => {})
    frame(1000 / 60)
    expect(hit).toHaveBeenCalledExactlyOnceWith(total / getHelynaRakeTickCount(), hero, "normal", false, true, "Rake")
    expect(bite.mock.invocationCallOrder[0]).toBeLessThan(hit.mock.invocationCallOrder[0])
    frame(1000 / 60)
    expect(victim.statusEffects.size).toBe(1)
    expect(bite).toHaveBeenCalledOnce()
    expect(hit).toHaveBeenCalledOnce()
    Reflect.get(hero, "returnToHuman").call(hero)
    for (const dot of victim.statusEffects) dot.update(HELYNA_RAKE_DURATION_MS)
    expect(hit).toHaveBeenCalledTimes(getHelynaRakeTickCount())
    expect(hit.mock.calls.reduce((sum, [value]) => sum + value, 0)).toBeCloseTo(total)
})

it("renders the lethal first Rake tick once after the last enemy triggers idle", () => {
    const { hero, victim, scene, frame } = natureArena()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    vi.spyOn(hero, "getPlacement").mockReturnValue("middle")
    vi.spyOn(hero, "isInAttackRange").mockReturnValue(true)
    vi.spyOn(hero, "withTargetUpdate").mockImplementation(() => {})
    vi.spyOn(victim, "withTargetUpdate").mockImplementation(() => {})
    const hit = vi.spyOn(victim, "takeDamage")
    const bite = vi.spyOn(RakeBiteFx.prototype, "initAnimation")
    hero.castAbility()
    victim.health = 1
    frame(1000 / 60)
    expect(hit).toHaveBeenCalledOnce()
    expect(hit.mock.calls[0][5]).toBe("Rake")
    expect(victim.active).toBe(false)
    expect(scene.state).toBe("idle")
    expect(bite).toHaveBeenCalledOnce()
    const fx = bite.mock.contexts[0] as RakeBiteFx
    expect(fx.active && fx.visible).toBe(true)
    const destroyed = vi.fn()
    fx.on("destroy", destroyed)
    events.emit("render") // Phaser emits this after the cameras have drawn the scene.
    expect(fx.active).toBe(false)
    expect(events.listenerCount("render")).toBe(0)
    events.emit("render")
    expect(destroyed).toHaveBeenCalledOnce()
})

it.each(["front", "middle"] as const)("defers the timed return from %s until the update after both freezes expire", placement => {
    const { hero, victim, frame } = natureArena()
    vi.spyOn(hero, "getPlacement").mockReturnValue(placement)
    hero.gainMana(hero.maxMana)
    const animal = placement === "front" ? ["bear", "rage"] : ["cat", "energy"]
    const resource = hero.getCurrentResourceValue()
    const duration = HELYNA_TRANSFORMATION_DURATION_MS
    const first = new Freeze(hero, victim, duration * 2)
    const second = new Freeze(hero, victim, duration * 3)
    first.start()
    second.start()
    for (let step = 1; step <= 3; step++) {
        frame(duration)
        expect([first.active, second.active]).toEqual([step < 2, step < 3])
        expect([hero.druidForm, hero.resourceType]).toEqual(animal)
        expect(hero.frozen).toBe(step < 3)
        // Rage can still increase from damage received during the freeze.
        if (hero.frozen && hero.resourceType === "energy") expect(hero.getCurrentResourceValue()).toBe(resource)
    }
    frame(0)
    expect([hero.druidForm, hero.resourceType]).toEqual(["human", "mana"])
})

it("restores mana and scale after bear regeneration and timed return", () => {
    const { hero, frame } = natureArena()
    const scale = hero.scale
    vi.spyOn(hero, "getPlacement").mockReturnValue("front")
    hero.castAbility()
    expect(hero.druidForm).toBe("bear")
    expect(hero.statusEffects.size).toBe(1)
    hero.health = hero.maxHealth / 4
    hero.rage = hero.maxRage
    Reflect.get(hero, "castFrenziedRegeneration").call(hero)
    expect(hero.statusEffects.size).toBe(2)
    frame(HELYNA_TRANSFORMATION_DURATION_MS)
    expect(hero.druidForm).toBe("human")
    expect(hero.resourceType).toBe("mana")
    expect(hero.scale).toBe(scale)
})
