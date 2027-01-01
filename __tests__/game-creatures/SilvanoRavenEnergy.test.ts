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
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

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

it("refunds a lost prey once through both furies and waits for recovery before spending again", () => {
    const { m, u, enemy, v, scene, addEnemy } = flock()
    const other = addEnemy(MonsterRegistry.create("skeleton", scene), 200, 160)
    other.canBeTargeted = false
    const cast = vi.fn()
    u.on("cast", cast)
    for (let i = 0; i < 2000 && !u.call; i++) m.regenMana(20)
    m.takeDamage(m.maxHealth * 5, enemy, "normal")
    expect(u.mourning).toBe(true)
    u.attackSpeed *= 0.55
    for (let i = 0; i < 500 && u.phase === "orbit"; i++) u.update(i * 20, 20)
    expect(u.phase).toBe("approach")
    expect(u.call).toBeGreaterThan(0)
    expect(u.energy).toBe(0)
    enemy.takeDamage(enemy.maxHealth * 5, v, "normal")
    u.update(0, 20)
    expect(u.phase).toBe("recover")
    expect(u.energy).toBe(u.maxEnergy)
    other.canBeTargeted = true
    for (let i = 0; i < 500 && u.phase !== "orbit"; i++) {
        u.update(i * 20, 20)
        expect(cast).toHaveBeenCalledOnce()
    }
    expect(u.phase).toBe("orbit")
    const hp = other.health
    for (let i = 0; i < 500 && other.health === hp; i++) u.update(i * 20, 20)
    expect(other.health).toBeLessThan(hp)
    expect(cast).toHaveBeenCalledTimes(2)
})

it("keeps a full bar through a long redirected flight until the next orbit", () => {
    const { u, enemy, m, scene, addEnemy } = flock()
    const second = addEnemy(MonsterRegistry.create("skeleton", scene), 340, 280)
    const spend = vi.spyOn(u, "spendResource")
    enemy.health = 1
    enemy.teleportTo(290, 290)
    u.attackSpeed *= 100
    for (let i = 0; i < 500 && u.phase !== "dive"; i++) u.update(i * 20, 20)
    expect(u.energy).toBe(u.maxEnergy)
    expect(u.target === enemy).toBe(true)
    enemy.takeDamage(enemy.maxHealth * 2, m, "normal")
    const hp = second.health
    for (let i = 0; i < 500 && u.phase !== "orbit"; i++) {
        u.update(i * 20, 20)
        expect(u.energy).toBe(u.maxEnergy)
        expect(spend).toHaveBeenCalledOnce()
    }
    expect(u.phase).toBe("orbit")
    expect(second.health).toBeLessThan(hp)
})

it("does not refund temporary untargetability even when the target reference is cleared", () => {
    const { u, enemy } = flock()
    for (let i = 0; i < 500 && u.phase === "orbit"; i++) u.update(i * 20, 20)
    expect(u.phase).toBe("approach")
    enemy.canBeTargeted = false
    enemy.removeFromEnemyTarget()
    u.update(0, 20)
    expect(u.phase).toBe("recover")
    expect(u.energy).toBeLessThan(u.maxEnergy)
})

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
    for (const bird of [u, v]) bird.update(100, 100)
    expect([u.energy, v.energy]).not.toEqual(initial)
    m.bond.clear()
    expect(m.bond.deploy()).toBe(true)
    expect(m.bond.beasts.map((bird) => bird.energy)).toEqual(initial)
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
