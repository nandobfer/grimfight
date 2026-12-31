import { expect, it } from "vitest"
import { setup } from "../support/bolor"
import { DruidTrait } from "../../src/game/systems/Traits/DruidTrait"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
it("converte subtotais e amplificações por fonte sem acumular no refresh", () => {
    const { a } = setup()
    const ap = "ap",
        ad = {}
    a.attributes.damage.reset(40)
    a.attributes.power.reset(60)
    expect([a.attackDamage, a.abilityPower]).toEqual([100, 0])
    a.attributes.power.set(ap, { flat: 0, percent: 50 })
    a.attributes.damage.set(ad, { flat: 0, percent: 100 })
    expect(a.attackDamage).toBe(260)
    a.attributes.power.set(ap)
    expect(a.attackDamage).toBe(200)
    a.refreshStats()
    const original = a.attackDamage
    a.refreshStats()
    expect(a.attackDamage).toBe(original)
    expect(a.abilitySheet().attackDamage).toBe(original)
})
it("Druida incide também no AP ganho após equipamentos, reversível imediatamente", () => {
    const { a, scene } = setup()
    scene.state = "idle"
    const hat = ItemRegistry.create("rabadon", scene)
    a.equipItem(hat)
    const trait = new DruidTrait(["bolor"])
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.druidsCount = trait.activeStage
    trait.applyModifier(a)
    const before = a.attackDamage
    a.addStatValue("abilityPower", 10)
    expect(a.attackDamage - before).toBeGreaterThan(10)
    a.addStatValue("abilityPower", -10)
    expect(a.attackDamage).toBeCloseTo(before)
    trait.removeFrom(a)
    expect(a.attackDamage).toBeLessThan(before)
    expect(a.abilityPower).toBe(0)
    const boosted = a.attackDamage
    a.unequipItem(hat)
    expect(a.attackDamage).toBeLessThan(boosted)
})
it("integra o relógio real do Archangel sem perder o acúmulo durante um refresh", async () => {
    const runtime = globalThis.Phaser
    const { FakeClock } = await import("../support/fakePhaser")
    Object.assign(globalThis, { Phaser: runtime })
    const { CombatClock } = await import("../../src/game/systems/CombatClock")
    const { INTERVAL_MS } = await import("../../src/game/systems/Items/completed/Archangelstaff")
    const { a, scene } = setup()
    const time = new FakeClock()
    Object.assign(scene, { state: "idle", time, combatClock: new CombatClock() })
    const staff = ItemRegistry.create("archangelstaff", scene)
    a.equipItem(staff)
    scene.startRound()
    const start = a.attackDamage
    const delta = scene.combatClock.advance(INTERVAL_MS)
    scene.events.emit("preupdate", delta, delta)
    time.advance(delta)
    scene.events.emit("update", delta, delta)
    const increased = a.attackDamage
    expect(increased).toBeGreaterThan(start)
    a.refreshStats()
    expect(a.attackDamage).toBeCloseTo(increased)
    scene.events.emit("gamestate", "idle")
    expect(a.attackDamage).toBeCloseTo(start)
})
