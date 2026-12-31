import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { battle } from "../support/silvanoBattle"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { OmenRaven } from "../../src/game/creature/classes/silvano/WildBeast"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { FeralTrait } from "../../src/game/systems/Traits/FeralTrait"

function flock() {
    const arena = battle(5)
    const { u, v } = arena
    if (!(u instanceof OmenRaven && v instanceof OmenRaven)) throw Error("wrong formation")
    return { ...arena, u, v }
}

function rate(bird: OmenRaven) {
    const initial = bird.energy
    bird.regenEnergy(100)
    return (bird.energy - initial) * 10
}

it("scales each replica in either order and removes its bonus on detach", () => {
    const results = [
        ["bow", "redbuff"],
        ["redbuff", "bow"],
    ].map((keys) => {
        const { m, u, v, scene } = flock()
        expect(u.energy).toBeGreaterThan(v.energy)
        expect(rate(u)).toBeCloseTo(22)
        const items = keys.map((key) => {
            const item = ItemRegistry.create(key, scene)
            item.id = key
            m.equipment.attach(item)
            m.refreshStats()
            expect(rate(v)).toBeCloseTo((v.energyPerSecond * v.attackSpeed) / v.baseAttackSpeed)
            return item
        })
        const boosted = rate(u)
        expect(boosted).toBeGreaterThan(u.energyPerSecond)
        m.refreshStats()
        expect(rate(u)).toBeCloseTo(boosted)
        for (const item of items) m.equipment.detach(item)
        m.refreshStats()
        expect(rate(u)).toBeCloseTo(u.energyPerSecond)
        return boosted
    })
    expect(results[0]).toBeCloseTo(results[1])
})

it("restarts with the original stagger after the pair is cleared and deployed again", () => {
    const { m, u, v } = flock()
    const initial = [u.energy, v.energy]
    for (const bird of [u,v]) bird.update(100,100)
    expect([u.energy,v.energy]).not.toEqual(initial)
    m.bond.clear()
    expect(m.bond.deploy()).toBe(true)
    expect(m.bond.beasts.map(bird => bird.energy)).toEqual(initial)
})

it("follows reductions, blocks invalid speeds and freezes energy", () => {
    const { u } = flock()
    u.attackSpeed *= 0.5
    expect(rate(u)).toBeCloseTo(u.energyPerSecond / 2)
    u.frozen = true
    const gain = vi.spyOn(u, "gainEnergy")
    expect(rate(u)).toBe(0)
    expect(gain).not.toHaveBeenCalled()
    u.frozen = false
    for (const value of [-1, NaN, Infinity]) {
        u.attackSpeed = value
        expect(rate(u)).toBe(0)
    }
})

it("applies two mana-driven calls and grief exactly once, then drops only the call", () => {
    const { m, u, enemy } = flock()
    const base = rate(u)
    const cast = vi.spyOn(m, "startCastingAbility")
    for (let i = 1; i <= 2; i++) {
        for (let n = 0; n < 2000 && cast.mock.calls.length < i; n++) m.regenMana(20)
        expect(cast).toHaveBeenCalledTimes(i)
        expect(m.mana).toBe(0)
        expect(u.call).toBeGreaterThan(0)
        expect(rate(u)).toBeCloseTo(base * (1 + u.call / 100))
    }
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(u.mourning).toBe(true)
    expect(rate(u)).toBeCloseTo(base * (1.5 + u.call / 100))
    for (let i = 0; i < 1000 && (u.call || u.energy > u.maxEnergy / 2); i++) u.update(i * 20, 20)
    expect(u.call).toBe(0)
    expect(rate(u)).toBeCloseTo(base * 1.5)
})

it("responds to Feral per raven after exposure and healing", () => {
    const { m, u, v, enemy, scene, addPlayer } = flock()
    const other = addPlayer(CharacterRegistry.create("helyna", scene, "ally"))
    const feral = new FeralTrait(["silvano", "helyna"])
    feral.startApplying([m, other])
    Object.assign(m.team, { activeTraits: [feral] })
    m.refreshStats()
    const normal = rate(v)
    expect(normal).toBeGreaterThan(v.energyPerSecond)
    for (let i = 0; i < 500 && !u.canBeTargeted; i++) u.update(i * 20, 20)
    for (let i = 0; i < 30 && !feral.isThreatened(u); i++) u.takeDamage(u.maxHealth * 0.05, enemy, "normal")
    expect(rate(u)).toBeGreaterThan(normal)
    expect(rate(v)).toBeCloseTo(normal)
    u.heal(u.maxHealth, { healer: m, source: "restoration" })
    expect(rate(u)).toBeCloseTo(normal)
})

it("holds full energy without prey and through recovery even at extreme speed", () => {
    const { u, enemy } = flock()
    const spend = vi.spyOn(u, "spendResource")
    enemy.setActive(false)
    u.attackSpeed *= 100
    for (let i = 0; i < 10; i++) u.update(i * 20, 20)
    expect(u.energy).toBe(u.maxEnergy)
    expect(spend).not.toHaveBeenCalled()
    enemy.setActive(true)
    const hp = enemy.health
    for (let i = 0; i < 100 && u.phase !== "recover"; i++) u.update(i * 20, 20)
    expect(enemy.health).toBeLessThan(hp)
    expect(u.phase).toBe("recover")
    for (let i = 0; i < 100 && u.phase !== "orbit"; i++) {
        expect(u.canBeTargeted).toBe(true)
        u.update(i * 20, 20)
        expect(spend).toHaveBeenCalledTimes(1)
    }
    expect(u.phase).toBe("orbit")
    expect(u.energy).toBe(u.maxEnergy)
    u.update(0, 20)
    expect(spend).toHaveBeenCalledTimes(2)
})
