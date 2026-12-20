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
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureEquipment, projectStats, stats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { composition, synergies, rebuild } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import type { PlayerTeam } from "../../src/game/creature/character/PlayerTeam"
import { RNG } from "../../src/game/tools/RNG"

function group(...names: string[]) {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter(), combatClock: { nowMs: 0 } })
    const units = names.map((name, i) => CharacterRegistry.create(name, scene, `member:${i}`))
    const team = { activeTraits: [], getChildren: () => units, contains: () => true } as unknown as PlayerTeam
    Object.assign(scene, { playerTeam: team, enemyTeam: { getChildren: () => [] }, addPlayerGold: vi.fn() })
    for (const u of units) {
        u.team = team
        u.refreshStats()
    }
    const gear = new AdventureEquipment(new AdventureLoot({ size: "medium", theme: "dark-dungeon", seed: 42, floor: 1 }, ItemRegistry))
    return { scene, units, gear, apply: (members = units) => rebuild(team, members, gear) }
}

it("mantém vida proporcional, escudo, trava, carga de equipamento e projeção com Colossi", () => {
    const { units, gear, apply } = group("maximus", "grok")
    const [u, g] = units,
        titan = { key: "titanresolve", id: "titan" }
    gear.sync(u, [titan])
    u.emit("damage-taken", 1, g)
    u.health = u.maxHealth / 3
    u.shield = 23
    u.manaLocked = true
    const base = stats(u)
    apply()
    apply()
    expect(u.maxHealth).toBeGreaterThan(base.maxHealth)
    expect(stats(u)).toEqual(projectStats(u, [titan], { titan: 1 }))
    expect(u.health / u.maxHealth).toBeCloseTo(1 / 3)
    expect(u.shield).toBe(23)
    expect(u.manaLocked).toBe(true)
    apply([u])
    expect(stats(u)).toEqual(base)
    u.active = false
    u.health = 0
    apply()
    expect(u.active).toBe(false)
    expect(u.health).toBe(0)
})
it("libera apenas o gatilho de Noble ao sair Arthas e preserva o progresso", () => {
    const { units, apply, scene } = group("maximus", "arthas")
    const [u, arthas] = units,
        other = vi.fn()
    u.on("kill", other)
    Object.assign(arthas, { castsCount: 2 })
    const chance = vi.spyOn(RNG, "chance").mockReturnValue(1)
    try {
        apply()
        apply()
        u.emit("kill", arthas)
        expect(scene.addPlayerGold).toHaveBeenCalledTimes(1)
        expect(scene.addPlayerGold).toHaveBeenCalledWith(u.level)
        expect(arthas).toHaveProperty("castsCount", 2)
        apply([u])
        u.emit("kill", arthas)
        expect(other).toHaveBeenCalledTimes(2)
        expect(scene.addPlayerGold).toHaveBeenCalledTimes(1)
        expect(u.listenerCount("kill")).toBe(1)
    } finally {
        chance.mockRestore()
    }
})
it("preserva canalização e contagem de ataques, sem repetir o gatilho de Incendiary", () => {
    const { units, apply } = group("megumin", "yue", "vania", "laherce")
    const [m, y, v, l] = units,
        prior = m.listenerCount("cast"),
        ad = l.attackDamage
    y.casting = true
    Object.assign(v, { attacksCount: 2 })
    apply()
    apply()
    expect(m.listenerCount("cast")).toBe(prior + 1)
    expect(y.casting).toBe(true)
    expect(v).toHaveProperty("attacksCount", 2)
    expect(l.attackDamage).toBeGreaterThan(ad)
    expect(stats(l)).toEqual(projectStats(l, [], {}))
    apply([m, l])
    expect(l.attackDamage).toBe(ad)
    expect(m.listenerCount("cast")).toBe(prior)
})
it("Grok ativa dois traits por nome distinto e concede os modificadores de cada estágio", () => {
    const names = ["maximus", "laherce", "grok", "grok"]
    const active = composition(names).filter((t) => t.activeStage)
    expect(active.map((t) => t.name).sort()).toEqual(["Attacker", "Colossi"])
    expect(synergies(names)).toEqual(synergies(names.slice(0, -1)))
    const unit = {
        baseAttackDamage: 20,
        baseMaxHealth: 100,
        health: 20,
        maxHealth: 100,
        armor: 0,
        lifesteal: 0,
        damage: 0,
        addStatValue(_: string, v: number) {
            this.damage += v
        },
    }
    for (const t of active) {
        expect(synergies(names).find((s) => s.name === t.name)?.stage).toBe(t.activeStage)
        t.applyModifier(unit as never)
    }
    expect(unit.armor).toBeGreaterThan(0)
    expect(unit.damage).toBeGreaterThan(0)
    expect(unit.lifesteal).toBeGreaterThan(0)
    expect(synergies(names.slice(0, 2)).some((s) => s.stage)).toBe(false)
})
