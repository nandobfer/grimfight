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
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { AdventureEquipment, stats, projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { DISENGAGE_MS } from "../../src/game/systems/Adventure/AdventureCombatState"
import { ArcanistTrait } from "../../src/game/systems/Traits/ArcanistTrait"
import { rebuild } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import { ExpeditionRuntime } from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import { STERAK_THRESHOLD } from "../../src/game/systems/Items/completed/Sterak"
import { RNG } from "../../src/game/tools/RNG"
import { heroFactor } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { AdventureExperience, requirement } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"

function setup(keys: string[]) {
    const clock = { nowMs: 0 }
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter(), combatClock: clock })
    const u = CharacterRegistry.create("maximus", scene, "a"),
        v = CharacterRegistry.create("laherce", scene, "b")
    u.refreshStats()
    v.refreshStats()
    Object.assign(scene, {
        enemyTeam: { getChildren: () => [v] },
        onHitFx: vi.fn(),
        playerTeam: { contains: () => true, damageChart: { plotHealing: vi.fn() } },
    })
    Object.assign(v, { team: scene.enemyTeam })
    const gear = new AdventureEquipment(new AdventureLoot({ size: "medium", seed: 42, floor: 1, theme: "dark-dungeon" }, ItemRegistry))
    const list = keys.map((key, i) => ({ key, id: "i" + (i + 1) }))
    gear.rebuild(u)
    gear.sync(u, list)
    const state = u.adventureCombat!
    const advance = (dt: number) => {
        clock.nowMs += dt
        state.advance()
    }
    return { u, v, gear, state, list, advance }
}

it.each([1, 4])("Noble ignora XP e aumenta o ouro só depois da vitória no andar %i", (floor) => {
    const { u, v, gear } = setup([])
    const npc = CharacterRegistry.create("arthas", u.scene, "npc:1")
    const gold = vi.fn()
    Object.assign(u.scene, { floor, addPlayerGold: gold })
    const flow = new AdventureExpedition()
    const expedition = Object.assign(Object.create(ExpeditionRuntime.prototype), { flow, config: { floor } }) as ExpeditionRuntime
    const team = Object.assign(u.scene.playerTeam, { activeTraits: [], getChildren: () => [u, npc] })
    for (const unit of [u, npc]) Object.assign(unit, { team })
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        game: u.scene,
        people: [{ unit: u }],
        npc: new Map([[1, { unit: npc }]]),
        economy: { authority: true, gear, expedition },
    }) as AdventureParty
    const kills = (heroGold: number) => {
        gold.mockClear()
        u.emit("kill", v)
        npc.emit("kill", v)
        expect(gold.mock.calls).toEqual([[heroGold], [heroGold - 1]])
    }
    const chance = vi.spyOn(RNG, "chance").mockReturnValue(0)
    try {
        party.restore([])
        for (const level of [1, 2, 3]) {
            u.setAdventureLevel(level, heroFactor(level))
            gear.rebuild(u)
            kills(floor + 1)
        }
        flow.phase = "battle"
        kills(floor + 1)
        expect(flow.resolve(true, false)).toBe("won")
        kills(floor + 2)
        party.restore([])
        kills(floor + 2)
    } finally {
        chance.mockRestore()
    }
})

it("atualiza a formação já aberta ao evoluir, preservando conjuração, recursos, acúmulos e caído", () => {
    const { u, v, gear, state, advance } = setup(["archangelstaff", "guinsoo", "sterak"])
    const xp = new AdventureExperience({ level: 1, xp: requirement(1) - 1, total: requirement(1) - 1 })
    xp.prepare(1, [{ id: "a", strong: false }])
    const people = [u, v].map((unit) => ({ unit, encounter: { playerId: "local" } }))
    const changed = vi.fn()
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        people,
        experience: xp,
        game: u.scene,
        config: { floor: 1 },
        economy: { gear, authority: true, changed },
        pending: new Set(),
        npc: new Map(),
        next: 0,
        recruitment: { revision: 1 },
        roster: [u.name, v.name].join(","),
    }) as AdventureParty
    state.contact(v)
    advance(DISENGAGE_MS / 2)
    u.emit("afterAttack", v)
    u.casting = true
    const sterak = [...u.items].find((i) => i.key === "sterak")!
    const shieldGains = vi.spyOn(u, "gainShield")
    expect(u.health / u.maxHealth).toBeGreaterThan(STERAK_THRESHOLD)
    u.takeDamage(u.health - (u.maxHealth * STERAK_THRESHOLD) / 2, v, "true")
    const shield = u.shield,
        fraction = u.health / u.maxHealth
    expect(shield).toBeGreaterThan(0)
    expect(sterak.expedition!.spent).toBe(true)
    u.mana = u.maxMana / 2
    v.active = false
    Object.assign(v, { team: { activeTraits: [] } })
    v.health = 0
    const items = [...u.items],
        mana = u.mana,
        max = u.maxHealth
    const progress = () => items.map((i) => [i.expedition!.elapsed, i.expedition!.hits, i.expedition!.spent])
    const before = progress()
    party.tick()
    expect(party.view?.rows[0].level).toBe(1)
    party.defeated("a")
    party.flushExperience()
    expect(party.view?.rows.map((r) => r.level)).toEqual([xp.progress.level, xp.progress.level])
    expect(u.maxHealth).toBeGreaterThan(max)
    expect(u.health / u.maxHealth).toBeCloseTo(fraction)
    expect(u.casting).toBe(true)
    expect(u.mana).toBe(mana)
    expect(u.shield).toBe(shield)
    expect(v.active).toBe(false)
    expect(v.health).toBe(0)
    expect([...u.items].every((item, i) => item === items[i])).toBe(true)
    expect(progress()).toEqual(before)
    expect(changed).toHaveBeenCalledOnce()
    v.active = true
    const hp = u.health
    u.takeDamage(shield + hp / 2, v, "true")
    expect(u.health).toBeLessThan(hp)
    expect(u.shield).toBe(0)
    expect(shieldGains).toHaveBeenCalledOnce()
    expect(sterak.expedition!.spent).toBe(true)
})

it.each([true, false, "received-only"] as const)("registra dano hostil mesmo sob escudo com emissão %s", (mode) => {
    const { u, v, state, advance } = setup(["archangelstaff"])
    u.shield = 100
    const hp = u.health
    u.takeDamage(0, v, "normal", false, mode)
    expect(state.fighting).toBe(false)
    u.takeDamage(1, v, "true", false, mode)
    expect(u.health).toBe(hp)
    expect(state.fighting).toBe(true)
    advance(DISENGAGE_MS - 1)
    u.takeDamage(1, v, "true", false, mode)
    advance(1)
    expect(state.generation).toBe(1)
    u.revivalProtectionUntil = state.deadline + 1
    u.takeDamage(1, v, "true", false, mode)
    advance(DISENGAGE_MS - 1)
    expect(state.fighting).toBe(false)
})

it("atribui dano letal à fonte efetiva e ignora o mestre de uma invocação", () => {
    const { u, v, state } = setup([])
    Object.assign(v, { scene: u.scene, die: vi.fn() })
    const clone = CharacterRegistry.create("maximus", u.scene, "clone")
    clone.master = u
    v.takeDamage(1, clone, "true", false, false)
    expect(state.fighting).toBe(false)
    v.takeDamage(v.maxHealth, u, "true", false, false)
    expect(v.die).toHaveBeenCalledOnce()
    expect(state.fighting).toBe(true)
})

it.each([
    ["krakenslayer", "deathblade", "attackDamage"],
    ["guinsoo", "bow", "attackSpeed"],
    ["archangelstaff", "rabadon", "abilityPower"],
] as const)("%s preserva por cópia, expira e recomeça sem deriva", (key, other, stat) => {
    const { u, v, gear, state, list, advance } = setup([key, key, other])
    const base = u[stat],
        count = u.listenerCount("afterAttack")
    for (let n = 0; n < 3; n++) {
        state.contact(v)
        u.emit("afterAttack", v)
        advance(DISENGAGE_MS - 1)
        const gained = u[stat]
        expect(gained).toBeGreaterThan(base)
        gear.rebuild(u)
        expect(u[stat]).toBeCloseTo(gained)
        gear.sync(u, list.slice(1))
        gear.sync(u, list)
        expect(u[stat]).toBeGreaterThan(base)
        expect(u[stat]).toBeLessThan(gained)
        advance(1)
        expect(u[stat]).toBeCloseTo(base)
        expect(u.listenerCount("afterAttack")).toBe(count)
    }
    gear.sync(u, [])
    expect(u.listenerCount("adventure-combat-time")).toBe(0)
})

it("Titan recompõe conversões, escala, fração de vida, escudo e escuta após o teto", () => {
    const { u, v, gear, state, list, advance } = setup(["titanresolve", "quicksilver", "strikersflail"])
    const base = stats(u),
        scale = u.scale
    u.health = u.maxHealth / 2
    u.shield = 12
    for (let n = 0; n < 3; n++) {
        state.contact(v)
        for (let j = 0; j < 100 && u.scale === scale; j++) u.emit("damage-taken", 1, v)
        expect(u.scale).toBeGreaterThan(scale)
        const grown = u.scale
        const hits = [...u.items].find((i) => i.key === "titanresolve")!.expedition!.hits
        const expected = projectStats(u, list, { i1: hits })
        for (const k of ["attackDamage", "abilityPower", "critChance", "maxHealth", "armor"] as const)
            expect(u[k]).toBeCloseTo(expected[k])
        gear.rebuild(u)
        expect(u.scale).toBeCloseTo(grown)
        advance(DISENGAGE_MS)
        expect(stats(u)).toEqual(base)
        expect(u.scale).toBeCloseTo(scale)
        expect(u.health / u.maxHealth).toBeCloseTo(0.5)
        expect(u.shield).toBe(12)
    }
})

it("Arcanist usa o estágio atual e apenas o tempo vivo do participante", () => {
    const { u, v, gear, state, advance } = setup([])
    const trait = new ArcanistTrait([u.name]),
        team = { activeTraits: [trait], getChildren: () => [u] }
    Object.assign(u, { team })
    const base = u.abilityPower
    for (const [stage, rule] of trait.stages) {
        trait.activeStage = stage
        gear.rebuild(u)
        advance(rule.delay)
        expect(u.abilityPower).toBe(base)
        state.contact(v)
        advance(rule.delay / 2)
        u.active = false
        advance(100)
        u.active = true
        gear.rebuild(u)
        expect(u.abilityPower).toBe(base)
        advance(rule.delay / 2)
        expect(u.abilityPower).toBeGreaterThan(base)
        advance(DISENGAGE_MS)
        expect(u.abilityPower).toBe(base)
    }
    state.contact(v)
    advance(state.arcane.period)
    rebuild(u.team, [u], gear)
    expect(u.abilityPower).toBe(base)
    expect(u.listenerCount("adventure-combat-time")).toBe(0)
})
