import { it, expect, vi, afterAll } from "vitest"
import { readFileSync, writeFileSync } from "node:fs"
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
import type { Silvano } from "../../src/game/creature/classes/Silvano"
import { formationFor } from "../../src/game/creature/character/BeastPlacement"
import { cellToCenter, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { type Character } from "../../src/game/creature/character/Character"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import * as numbers from "../../src/game/ui/DamageNumbers"
import { FeralTrait } from "../../src/game/systems/Traits/FeralTrait"
import { DruidTrait } from "../../src/game/systems/Traits/DruidTrait"
import { NatureBolt } from "../../src/game/objects/Projectile/NatureBolt"
import { AdventureCombatState, DISENGAGE_MS } from "../../src/game/systems/Adventure/AdventureCombatState"
import { AdventureEquipment } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { PlayerTeam } from "../../src/game/creature/character/PlayerTeam"
import { rebuild } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { DungeonLayout, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { restoreSummon, summonState } from "../../src/game/systems/Adventure/Heroes/AdventureSummons"
import type { Creature } from "../../src/game/creature/Creature"
import { OmenRaven } from "../../src/game/creature/classes/silvano/WildBeast"
import { Game } from "../../src/game/scenes/Game"
import { AdventureScene } from "../../src/game/scenes/AdventureScene"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { AdventureFloorSnapshot, restoreItemProgress } from "../../src/game/systems/Adventure/Expedition/AdventureFloorSnapshot"
import { checkpointSources, type Save } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import type { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { BLOODTHIRSTER_THRESHOLD } from "../../src/game/systems/Items/completed/Bloodthirster"
import { battle, g } from "../support/silvanoBattle"
import { CombatProximity } from "../../src/game/systems/Movement/CombatProximity"
import { DungeonOccupancy } from "../../src/game/systems/Adventure/Dungeon/DungeonOccupancy"
import { Silvia } from "../../src/game/creature/classes/Silvia"

function expedition(row: number, attempt: string, spent: string[] = [], phase: "explore" | "battle" = "explore") {
    const arena = battle(row)
    const { scene, m, enemy, u, v } = arena
    const clock = { nowMs: 0, frameDeltaMs: 20 }
    Object.assign(scene, { combatClock: clock })
    Object.defineProperty(scene, "arenaBounds", { value: undefined })
    const map = new DungeonLayout(18, 16, 0)
    map.carve(1, 1, 13, 4)
    map.carve(11, 2, 3, 12)
    const nav = new DungeonNavigation(new DungeonGeometry(map))
    const encounter = new AdventureEncounter(attempt, "host")
    const gear = new AdventureEquipment({} as AdventureLoot, spent)
    m.id = `${attempt}:host`
    m.bond.seat = "silvano"
    m.stance = row === 5 ? "back" : "middle"
    const bind = (actor: Creature) => {
        const ai = new AdventureCompanion(actor, encounter, nav, 0)
        ai.leader = m
        actor.control = ai
    }
    scene.events.on("adventure-summon", bind)
    for (const actor of [m, u, v]) {
        bind(actor)
        actor.teleportTo(150, 120)
    }
    enemy.teleportTo(165, 120)
    enemy.visible = true
    gear.rebuild(m)
    const adventure = new AdventureScene("silvano", { size: "small", seed: 264, floor: 1, theme: "dragons-lair" })
    Object.assign(adventure, {
        state: "fighting",
        combatClock: clock,
        economy: { gear },
        expedition: { phase },
        playerTeam: { getChildren: (includeMinions: boolean) => (includeMinions ? [m, ...m.bond.beasts] : [m]) },
    })
    scene.events.on("preupdate", adventure["advanceCombat"])
    const frame = () => {
        clock.nowMs += clock.frameDeltaMs
        scene.events.emit("preupdate")
    }
    return { ...arena, nav, clock, gear, frame }
}

it("keeps a mana-driven Call before contact and locks stance during the first approach", () => {
    const { m, u, frame, enemy } = expedition(5, "call")
    for (let i = 0; i < 3000 && !u.call; i++) {
        frame()
        m.regenMana(20)
    }
    expect(u.call).toBeGreaterThan(0)
    expect(m.mana).toBe(0)
    frame()
    expect(u.call).toBeGreaterThan(0)
    expect(m.adventureCombat?.fighting).toBe(true)
    expect(enemy.health).toBe(enemy.maxHealth)
    for (let n = 0; n < DISENGAGE_MS / 20 + 2; n++) frame()
    expect(u.call).toBe(0)
    if (!(u instanceof OmenRaven)) throw Error("expected raven")
    for (let n = 0; n < 500 && u.phase === "orbit"; n++) {
        frame()
        u.update(n * 20, 20)
    }
    expect(u.phase).toBe("approach")
    expect(m.adventureCombat?.fighting).toBe(true)
    const party = Object.assign(Object.create(AdventureParty.prototype), { npc: new Map() })
    expect(party.changeStance({ unit: m }, m.id)).toBe(false)
    expect(m.bond.beasts[0]).toBe(u)
    const hp = enemy.health
    for (let i = 0; i < 200 && enemy.health === hp; i++) u.update(i * 20, 20)
    expect(enemy.health).toBeLessThan(hp)
})

const dives: object[] = []
afterAll(() => {
    const run = process.env.SILVANO_REDIRECT
    if (!run) return
    const path = "docs/evidence/gri-264/rasantes.json"
    writeFileSync(path, JSON.stringify({ run, dives }, null, 2) + "\n")
    expect(JSON.parse(readFileSync(path, "utf8"))).toEqual({ run, dives })
})

function pursuit(arena = battle(5)) {
    const { u, v, scene, enemy, effects } = arena
    if (!(u instanceof OmenRaven && v instanceof OmenRaven)) throw Error("expected ravens")
    const audio = vi.fn()
    Object.assign(scene, { audioDirector: { emit: audio } })
    const casts = vi.fn(),
        published = vi.fn()
    u.on("cast", casts)
    scene.events.on("creature-cast", published)
    const basic = vi.spyOn(u, "startAttack")
    const charges: number[][] = []
    const spend = u.spendResource.bind(u)
    vi.spyOn(u, "spendResource").mockImplementation((value) => {
        const before = u.energy
        const result = spend(value)
        charges.push([before, u.energy])
        return result
    })
    const add = (x: number, y: number, hp: number, max = 1000) => {
        const t = arena.addEnemy(MonsterRegistry.create("skeleton", scene), x, y)
        t.visible = true
        t.maxHealth = max
        t.health = hp
        return t
    }
    const kill = (t: Creature) => {
        t.takeDamage(t.maxHealth * 5, arena.m, "normal")
        expect(t.active).toBe(false)
    }
    let now = 0
    const step = () => u.update((now += 20), 20)
    const until = (done: () => boolean, tick = step) => {
        for (let i = 0; i < 1000 && !done(); i++) tick()
        expect(done()).toBe(true)
    }
    const sounds = (key: string) => audio.mock.calls.filter(([name]) => name === key)
    enemy.health = 1
    enemy.teleportTo(280, 100)
    return { ...arena, u, v, add, kill, charges, casts, published, basic, step, until, sounds, effects }
}

it.each(["approach", "dive", "arrival"])("continues two paid dives when prey dies during %s", (moment) => {
    const { u, enemy, step, until, add, kill, charges, casts, published, basic, sounds, effects } = pursuit()
    const victim = add(55, 128, 3000, 10000)
    const decoy = add(120, 140, 400)
    for (let n = 1; n <= 2; n++) {
        const prey = n === 1 ? enemy : add(280, 100, 1)
        until(() => u.phase === (moment === "approach" ? "approach" : "dive"))
        expect(u.target === prey).toBe(true)
        step()
        const remaining = u.time
        const partial = u.energy
        const hp = victim.health
        if (moment === "arrival") {
            const intercept = () => {
                if (Math.hypot(u.x - prey.x, u.y - prey.y) > 0.001) return
                u.off("move", intercept)
                kill(prey)
            }
            u.on("move", intercept)
            until(() => !prey.active)
            expect(u.x).toBeCloseTo(prey.x)
            expect(u.y).toBeCloseTo(prey.y)
        } else {
            kill(prey)
            step()
        }
        expect(u.target === victim).toBe(true)
        expect(u.phase).toBe(moment === "approach" ? "approach" : "dive")
        expect(u.time).toBe(Math.max(0, remaining - 20))
        expect(u.canBeTargeted).toBe(true)
        expect(u.energy).toBeGreaterThan(partial)
        expect(u.energy).toBeLessThan(u.maxEnergy)
        expect(victim.health).toBe(hp)
        const energy = u.energy,
            index = effects.length
        const text = vi.spyOn(numbers, "showDamageText")
        until(() => u.phase === "recover")
        expect(victim.health).toBeLessThan(hp)
        expect(text).toHaveBeenCalledOnce()
        expect(text.mock.calls[0][3]).toBe(Math.round(hp - victim.health))
        expect(effects.slice(index)).toHaveLength(1)
        expect(effects.indexOf(effects[index])).toBe(index)
        expect(charges).toHaveLength(n)
        expect(charges[n - 1]).toEqual([u.maxEnergy, 0])
        expect(casts).toHaveBeenCalledTimes(n)
        expect(published).toHaveBeenCalledTimes(n)
        expect(sounds("wingDive")).toHaveLength(n)
        expect(sounds("talons")).toHaveLength(n)
        expect(sounds("talons")[n - 1][4] === victim).toBe(true)
        expect(basic).not.toHaveBeenCalled()
        dives.push({
            moment,
            n,
            charge: charges[n - 1],
            energy,
            from: [prey.x, prey.y],
            to: [victim.x, victim.y],
            damage: hp - victim.health,
            number: text.mock.calls[0][3],
            fx: effects.length - index,
            casts: casts.mock.calls.length,
            starts: sounds("wingDive").length,
            hits: sounds("talons").length,
        })
        text.mockRestore()
    }
    expect(decoy.health).toBe(400)
})

it("follows consecutive deaths, breaks ties in order and strikes a summoned enemy", () => {
    const { u, enemy, enemyTeam, scene, kill, add, until, step, charges, casts, sounds } = pursuit()
    const a = add(250, 160, 100),
        b = add(205, 210, 100)
    const protectedEnemy = add(130, 90, 5)
    Object.assign(scene, { combatClock: { nowMs: 1 } })
    protectedEnemy.revivalProtectionUntil = Number.MAX_SAFE_INTEGER
    const minion = MonsterRegistry.create("skeleton", scene)
    enemyTeam.minions.add(minion)
    minion.teleportTo(65, 125)
    minion.refreshStats()
    const hp = minion.health
    until(() => u.phase === "dive")
    const path = []
    for (const target of [enemy, a, b]) {
        expect(u.target === target).toBe(true)
        path.push([target.x, target.y, u.x, u.y, u.energy])
        kill(target)
        step()
        expect(u.phase).toBe("dive")
    }
    expect(u.target === minion).toBe(true)
    protectedEnemy.revivalProtectionUntil = 0
    until(() => u.phase === "recover")
    expect(minion.health).toBeLessThan(hp)
    expect(protectedEnemy.health).toBe(5)
    expect(charges).toHaveLength(1)
    expect(casts).toHaveBeenCalledOnce()
    expect(sounds("talons")).toHaveLength(1)
    dives.push({ path, damage: hp - minion.health, charges })
})

it("only the second raven redirects after the first kills their shared target", () => {
    const { u, v, enemy, add, step, until, sounds, charges } = pursuit()
    enemy.teleportTo(160, 60)
    const other = add(285, 175, 750)
    const second = vi.spyOn(v, "spendResource")
    // Delay the first bird's flight while its companion naturally finishes charging.
    until(() => u.phase === "dive")
    u.frozen = true
    const tick = () => {
        step()
        v.update(0, 20)
    }
    const energy = u.energy
    until(() => v.phase === "approach", tick)
    expect(u.energy).toBe(energy)
    expect(v.target === enemy && u.target === enemy).toBe(true)
    u.frozen = false
    until(() => !enemy.active, tick)
    expect(u.phase).toBe("recover")
    expect(v.target === other).toBe(true)
    until(() => v.phase === "recover", tick)
    expect(other.health).toBeLessThan(750)
    expect(charges).toHaveLength(1)
    expect(second).toHaveBeenCalledOnce()
    expect(sounds("talons").map((call) => call[2].slot)).toEqual([u.slot, v.slot])
    dives.push({
        slots: sounds("talons").map((call) => call[2].slot),
        first: enemy.health,
        second: other.health,
        starts: sounds("wingDive").length,
    })
})

it("cannot land or refund after the bird dies in flight", () => {
    const { u, enemy, until, step, sounds } = pursuit()
    until(() => u.phase === "dive")
    const energy = u.energy
    u.takeDamage(u.maxHealth * 4, enemy, "normal")
    for (let i = 0; i < 200; i++) step()
    expect(u.active).toBe(false)
    expect(u.energy).toBe(energy)
    expect(sounds("talons")).toHaveLength(0)
})

it("stays committed when another prey becomes weaker and resamples health only after a death", () => {
    const { u, enemy, add, kill, step, until, m, sounds } = pursuit()
    enemy.health = enemy.maxHealth / 4
    const preferred = add(240, 110, 500)
    const wounded = add(90, 115, 800)
    until(() => u.phase === "dive")
    wounded.takeDamage(650, m, "true")
    expect(wounded.health / wounded.maxHealth).toBeLessThan(enemy.health / enemy.maxHealth)
    step()
    expect(u.target === enemy).toBe(true)
    kill(enemy)
    const before = wounded.health
    until(() => u.phase === "recover")
    expect(wounded.health).toBeLessThan(before)
    expect(preferred.health).toBe(500)
    expect(sounds("talons")).toHaveLength(1)
})

it("refunds the paid charge if the sole survivor has no safe route", () => {
    const arena = expedition(5, "isolated")
    const { m, u, enemy, add, kill, until, charges, casts, sounds } = pursuit(arena)
    Object.assign(u, { width: 32, height: 32, originX: 0.5, originY: 0.5 })
    const tick = () => {
        arena.frame()
        u.update(arena.clock.nowMs, 20)
    }
    enemy.visible = false
    until(() => u.energy === u.maxEnergy, tick)
    m.teleportTo(10.5 * tile, 4.5 * tile)
    u.teleportTo(m.x, m.y)
    enemy.teleportTo(9 * tile, 4.5 * tile)
    enemy.visible = true
    tick()
    const blocked = add(10 * tile, 5 * tile - 1, 10)
    expect(u.control?.canDiveTo?.(blocked)).toBe(false)
    kill(enemy)
    tick()
    expect(u.energy).toBe(u.maxEnergy)
    expect(u.phase).toBe("recover")
    until(() => u.phase === "orbit", tick)
    tick()
    expect(u.phase).toBe("orbit")
    expect(charges).toHaveLength(1)
    expect(casts).toHaveBeenCalledOnce()
    expect(sounds("talons")).toHaveLength(0)
    expect(blocked.health).toBe(10)
})

it("reroutes a paid dive around the corner, skipping a wounded enemy against the wall", () => {
    const arena = expedition(5, "redirect")
    const { nav, frame, clock } = arena
    const { m, u, enemy, add, kill, until, charges } = pursuit(arena)
    Object.assign(u, { width: 32, height: 32, originX: 0.5, originY: 0.5 })
    const body = bodyExtentsOf(u)
    enemy.visible = false
    const tick = () => {
        frame()
        u.update(clock.nowMs, 20)
    }
    until(() => u.energy === u.maxEnergy, tick)
    m.teleportTo(10.5 * tile, 4.5 * tile)
    u.teleportTo(m.x, m.y)
    enemy.teleportTo(9 * tile, 4.5 * tile)
    enemy.visible = true
    tick()
    expect(u.target === enemy).toBe(true)
    const blocked = add(10 * tile, 5 * tile - 1, 10)
    const next = add(11.5 * tile, 5.45 * tile, 200)
    expect(u.control?.local?.(blocked)).toBe(true)
    expect(u.control?.canDiveTo?.(blocked)).toBe(false)
    expect(nav.clear(u, next, body)).toBe(false)
    kill(enemy)
    const path = []
    tick()
    expect(u.target === next).toBe(true)
    until(
        () => u.y > 5 * tile,
        () => {
            const from = { x: u.x, y: u.y }
            tick()
            expect(nav.clear(from, u, body)).toBe(true)
            path.push([u.x, u.y])
        },
    )
    const last = add(12 * tile, 6 * tile, 500)
    kill(next)
    until(() => u.phase === "recover", tick)
    expect(last.health).toBeLessThan(500)
    expect(charges).toHaveLength(1)
    dives.push({ corner: path, damage: 500 - last.health, charges })
})

it("ends grief between encounters even while Silvano stays down", () => {
    const { m, u, v, enemy, frame } = expedition(4, "grief")
    u.adventureCombat!.contact(enemy)
    frame()
    const base = u.attackDamage
    m.takeDamage(m.maxHealth * 5, enemy, "normal")
    v.takeDamage(v.maxHealth * 5, enemy, "normal")
    expect(u.attackDamage).toBeGreaterThan(base)
    for (let i = 0; i < DISENGAGE_MS / 20 + 3; i++) frame()
    expect(m.bond.engaged).toBe(false)
    expect(u.mourning).toBe(false)
    expect(m.bond.beasts.filter((b) => b.active)).toHaveLength(1)
    u.adventureCombat!.contact(enemy)
    frame()
    expect(m.bond.engaged).toBe(true)
    expect(u.attackDamage).toBe(base)
})

it.each(["expired", "active", "boss"])("reconciles grief on checkpoint resume: %s", (state) => {
    const phase = state === "boss" ? "battle" : "explore"
    const { m, u, v, enemy, frame, clock } = expedition(4, "before-save", [], phase)
    const base = u.attackDamage
    u.adventureCombat!.contact(enemy)
    frame()
    m.takeDamage(m.maxHealth * 5, enemy, "normal")
    v.takeDamage(v.maxHealth * 5, enemy, "normal")
    const grief = u.attackDamage
    expect(grief).toBeGreaterThan(base)
    if (state !== "active") {
        // Save on the very frame that advance() expires the last clock, before explore() runs again.
        const ticking = () => [m, u, v].some(actor => actor.adventureCombat?.fighting)
        for (let i = 0; i < DISENGAGE_MS / clock.frameDeltaMs + 2 && ticking(); i++) frame()
        expect(ticking()).toBe(false)
        expect(m.bond.engaged).toBe(state === "boss")
    }
    expect(u.mourning).toBe(true)
    const ids = new Map<Creature, string>([[m, "silvano"], [u, "summon:1"]])
    const actors = Array.from(ids, ([actor, id]) => {
        const { name, x, y, active, health, mana, energy, rage, shield, facing } = actor
        return {
            id, name, x, y, active, health, mana, energy, rage, shield, facing, items: [],
            combat: actor.adventureCombat!.snapshot(clock.nowMs),
            summon: summonState(actor, ids, clock.nowMs),
        }
    })
    const saved = JSON.parse(JSON.stringify({ actors, expedition: { phase } }))
    const next = expedition(4, "after-save", [], phase)
    next.m.bond.clear()
    const units = new Map<string, Creature>([["silvano", next.m]])
    const snapshot: AdventureFloorSnapshot = Object.assign(Object.create(AdventureFloorSnapshot.prototype), {
        groups: [],
        actors: () => units,
        flow: { ruler: next.enemy, resume: vi.fn(), group: { restore: vi.fn(), replayMinions: vi.fn() } },
        sight: { geo: { applyDoors: vi.fn() }, resume: vi.fn() },
        economy: { gear: next.gear, formation: { resumeSelection: vi.fn() } },
    })
    snapshot.resume(saved, vi.fn())
    const wolf = next.m.bond.beasts[0]
    expect(next.m.active).toBe(false)
    expect(next.m.bond.engaged).toBe(state !== "expired")
    expect(wolf.mourning).toBe(state !== "expired")
    expect(wolf.attackDamage).toBe(state === "expired" ? base : grief)
    if (state === "expired") {
        wolf.adventureCombat!.contact(next.enemy)
        next.frame()
        expect(next.m.bond.engaged).toBe(true)
        expect(wolf.attackDamage).toBe(base)
    }
})

it("retains grief damage across Hullcrusher isolation changes", () => {
    const { m, u, scene, gear, enemy, frame, addPlayer } = expedition(4, "isolation")
    const ally = addPlayer(CharacterRegistry.create("clover", scene, "ally"), u.x + 10, u.y)
    gear.sync(m, [{ id: "hull", key: "hullcrusher" }])
    expect([...u.items].some((item) => item.key === "hullcrusher" && item.inherited)).toBe(true)
    u.adventureCombat!.contact(enemy)
    const base = u.attackDamage
    m.takeDamage(m.maxHealth * 5, enemy, "normal")
    const grief = u.attackDamage
    expect(grief).toBeGreaterThan(base)
    const changed = vi.fn()
    u.on("isolation-change", changed)
    ally.teleportTo(350, 120)
    frame()
    expect(u.attackDamage).toBeGreaterThan(grief)
    ally.teleportTo(u.x + 10, u.y)
    frame()
    expect(changed).toHaveBeenCalledTimes(2)
    expect(u.attackDamage).toBe(grief)
    gear.rebuild(u)
    expect(u.attackDamage).toBe(grief)
})

it("shows earned rage after changing the master's equipment", () => {
    const { m, u, gear, attack } = expedition(4, "rage")
    attack(u)
    const rage = u.rage
    expect(rage).toBeGreaterThan(0)
    const showResource = vi.fn()
    Object.assign(u, { hud: { showResource, showHealth: vi.fn(), showShield: vi.fn() } })
    gear.sync(m, [{ id: "bow", key: "bow" }])
    expect(u.rage).toBe(rage)
    expect(showResource).toHaveBeenLastCalledWith(rage, u.maxRage)
})

it("keeps an exposed raven in area queries without blocking either movement system", () => {
    const { u, m, scene, until } = pursuit()
    until(() => u.phase === "dive")
    const proximity = new CombatProximity<Creature>({ currentFrame: () => 1, forEachCombatant: (visit) => visit(u) })
    Object.assign(scene, { combatProximity: proximity })
    m.teleportTo(u.x - 10, u.y)
    expect(u.canBeTargeted).toBe(true)
    expect(proximity.queryCircle(m.x, m.y, 50, [])).toContain(u)
    expect(proximity.queryAvoidanceNeighbors(m.x, m.y, [])).toHaveLength(0)
    expect(new DungeonOccupancy().steer(m, u)).toEqual({ x: m.x + 16, y: m.y })
})

it("yields to Silvia's pull on the final movement step until her tween releases the raven", () => {
    const { u, enemy, scene, step, until, tweens, addEnemy, sounds } = pursuit()
    Object.assign(scene.enemyTeam, { activeTraits: [] })
    const caster = addEnemy(new Silvia(scene, "chains"), 100, 100)
    until(() => u.phase === "dive")
    const grab = () => {
        if (Math.hypot(u.x - enemy.x, u.y - enemy.y) > 0.001) return
        u.off("move", grab)
        caster["pullTargetToFront"](u, { destroy: vi.fn(), pull: vi.fn() } as never)
    }
    u.on("move", grab)
    until(() => u.moveLocked)
    const pull = tweens.find((t) => t.config.targets === u && t.config.ease === "Cubic.easeOut")!.config
    for (let i = 0; i < 5; i++) {
        const x = u.x - 8
        u.x = x
        step()
        expect(u.x).toBe(x)
        expect(u.phase).toBe("dive")
        expect(sounds("talons")).toHaveLength(0)
    }
    ;(pull.onComplete as () => void)()
    expect(u.moveLocked).toBe(false)
    const hp = caster.health
    until(() => u.phase === "recover")
    expect(caster.health).toBeLessThan(hp)
    expect(enemy.health).toBe(1)
})

it.each(["approach", "dive", "lost", "redirected", "untargetable"])("resumes the same Adventure cast: %s", (state) => {
    const arena = expedition(5, "save")
    const { m, u, enemy, add, kill, until, step } = pursuit(arena)
    enemy.teleportTo(250, 120)
    const other = add(100, 120, 600)
    until(() => u.phase === (state === "approach" ? "approach" : "dive"))
    step()
    if (state === "lost" || state === "redirected") kill(enemy)
    if (state === "redirected") step()
    if (state === "untargetable") {
        enemy.canBeTargeted = false
        enemy.removeFromEnemyTarget()
        expect(u.target).toBeUndefined()
    }
    const saved = JSON.parse(
        JSON.stringify({
            id: "summon:1",
            name: u.name,
            x: u.x,
            y: u.y,
            health: u.health,
            active: u.active,
            shield: u.shield,
            energy: u.energy,
            rage: u.rage,
            mana: u.mana,
            facing: u.facing,
            target: u.target === other ? "other" : u.target ? "first" : undefined,
            summon: summonState(
                u,
                new Map<Creature, string>([
                    [m, "silvano"],
                    [enemy, "first"],
                    [other, "other"],
                ]),
                0,
            ),
        }),
    )
    const next = expedition(5, "resume")
    next.m.bond.clear()
    const first = next.enemy
    first.teleportTo(enemy.x, enemy.y)
    first.active = enemy.active
    first.canBeTargeted = enemy.canBeTargeted
    const second = next.addEnemy(MonsterRegistry.create("skeleton", next.scene), other.x, other.y)
    second.visible = true
    const units = new Map<string, Creature>([
        ["silvano", next.m],
        ["first", first],
        ["other", second],
    ])
    const snapshot: AdventureFloorSnapshot = Object.assign(Object.create(AdventureFloorSnapshot.prototype), {
        groups: [],
        actors: () => units,
        flow: { ruler: first, resume: vi.fn() },
        sight: { geo: { applyDoors: vi.fn() }, resume: vi.fn() },
        economy: { gear: next.gear, formation: { resumeSelection: vi.fn() } },
    })
    const published = vi.fn()
    next.scene.events.on("creature-cast", published)
    snapshot.resume({ actors: [saved], expedition: { phase: "explore" } } as Parameters<AdventureFloorSnapshot["resume"]>[0], vi.fn())
    const bird = units.get(saved.id)
    if (!(bird instanceof OmenRaven)) throw Error("missing raven")
    expect([bird.energy, bird.phase, bird.time]).toEqual([u.energy, u.phase, u.time])
    const victim = enemy.active ? first : second
    const hp = victim.health
    until(
        () => bird.phase === "recover",
        () => bird.update(0, 20),
    )
    if (state === "untargetable") {
        expect(victim.health).toBe(hp)
        expect(second.health).toBe(second.maxHealth)
        expect(bird.energy).toBeLessThan(bird.maxEnergy)
    } else expect(victim.health).toBeLessThan(hp)
    expect(published).not.toHaveBeenCalled()
})

it("saves the charge for reachable prey when the weakest visible target hugs a wall", () => {
    const { u, enemy, nav, frame, clock, scene, addEnemy } = expedition(5, "blocked")
    if (!(u instanceof OmenRaven)) throw Error("expected raven")
    Object.assign(u, { width: 32, height: 32, originX: 0.5, originY: 0.5 })
    Object.assign(u.body, { sourceWidth: 32, sourceHeight: 32, offset: { x: 0, y: 0 } })
    const body = bodyExtentsOf(u)
    enemy.teleportTo(210, tile + body.top / 2)
    enemy.health = enemy.maxHealth / 4
    const initial = enemy.health
    const step = () => {
        frame()
        u.update(clock.nowMs, 20)
    }
    expect(u.control?.local?.(enemy)).toBe(true)
    expect(nav.route(u, enemy, body).reached).toBe(false)
    const spend = vi.spyOn(u, "spendResource")
    for (let n = 0; n < 500 && u.energy < u.maxEnergy && !spend.mock.calls.length; n++) step()
    expect(spend).not.toHaveBeenCalled()
    expect(u.energy).toBe(u.maxEnergy)
    const reachable = addEnemy(MonsterRegistry.create("skeleton", scene), 220, 150)
    reachable.visible = true
    expect(u.control?.local?.(enemy)).toBe(true)
    const hp = reachable.health
    step()
    expect(u.target === reachable).toBe(true)
    expect(spend).toHaveBeenCalledOnce()
    expect(u.energy).toBe(0)
    for (let n = 0; n < 200 && reachable.health === hp; n++) step()
    expect(reachable.health).toBeLessThan(hp)
    expect(enemy.health).toBe(initial)
    expect(u.phase).toBe("recover")
})

it("routes the first dive around a visible corner with clearance for the entire body", () => {
    const { u, m, enemy, nav, clock, frame } = expedition(5, "corner")
    if (!(u instanceof OmenRaven)) throw Error("expected raven")
    enemy.visible = false
    Object.assign(u, { width: 32, height: 32, originX: 0.5, originY: 0.5 })
    const body = bodyExtentsOf(u)
    const step = () => {
        frame()
        u.update(clock.nowMs, 20)
    }
    for (let n = 0; n < 500 && u.energy < u.maxEnergy; n++) step()
    m.teleportTo(10.5 * tile, 4.5 * tile)
    u.teleportTo(m.x, m.y)
    enemy.teleportTo(11.5 * tile, 5.45 * tile)
    enemy.visible = true
    expect(u.control?.local?.(enemy)).toBe(true)
    expect(nav.clear(u, enemy, body)).toBe(false)
    const hp = enemy.health
    for (let n = 0; n < 300 && hp === enemy.health; n++) {
        const from = { x: u.x, y: u.y }
        step()
        expect(nav.clear(from, u, body)).toBe(true)
    }
    expect(enemy.health).toBeLessThan(hp)
    expect(u.phase).toBe("recover")
})

it("opens the Tower fight with exactly one rolled Crownguard shield per beast", () => {
    const { m, u, v, scene } = battle(4)
    Object.assign(scene, {
        state: "idle",
        cancelPendingDrags: vi.fn(),
        cancelItemDrags: vi.fn(),
        invalidateCharacterCount: vi.fn(),
        changeState: Game.prototype.changeState,
        battleTimer: { start: vi.fn() },
        battleTimerHud: { update: vi.fn() },
        applyGameSpeed: vi.fn(),
    })
    Object.assign(scene.enemyTeam, { reset: vi.fn() })
    Object.assign(scene.playerTeam, { reset: () => m.refreshStats() })
    Object.assign(scene.playerTeam.damageChart, { reset: vi.fn() })
    const roll = vi
        .spyOn(ItemRegistry, "randomCompleted")
        .mockReturnValueOnce(ItemRegistry.create("crownguard", scene))
        .mockReturnValueOnce(ItemRegistry.create("guinsoo", scene))
    const shields = [u, v].map((b) => vi.spyOn(b, "gainShield"))
    try {
        m.equipment.attach(ItemRegistry.create("thiefsgloves", scene))
        m.refreshStats()
        expect(scene.startRound()).toBe(true)
        expect(roll).toHaveBeenCalledTimes(2)
        for (const [index, bird] of [u, v].entries()) {
            expect(shields[index]).toHaveBeenCalledTimes(1)
            expect(bird.shield).toBeGreaterThan(0)
        }
    } finally {
        roll.mockRestore()
    }
})
function board(row = 3) {
    const units: Character[] = []
    const { scene } = createCreatureScene({
        events: new Phaser.Events.EventEmitter(),
        enemyTeam: { getChildren: () => [] },
        grid: {
            ...g,
            geometry: () => g,
            worldToCell: (x: number, y: number) => worldToCell(g, x, y),
            cellToCenter: (col: number, row: number) => cellToCenter(g, { col, row }),
            getBandForRow: (r: number) => ["front", "middle", "back"][r - 3],
        },
    })
    const m = CharacterRegistry.create("silvano", scene, "one") as Silvano
    const team = {
        contains: (u: Character) => u === m,
        getChildren: () => [m, ...units],
        activeTraits: [],
        auras: new Set(),
        augments: new Set(),
        minions: {
            add: (u: Character) => {
                units.push(u)
                u.once("destroy", () => units.splice(units.indexOf(u), 1))
            },
        },
        placeAt: (u: Character, p: { x: number; y: number }) => {
            u.boardX = p.x
            u.boardY = p.y
            u.setPosition(p.x, p.y)
        },
    }
    Object.assign(scene, { playerTeam: team })
    m.team = scene.playerTeam
    team.placeAt(m, cellToCenter(g, { col: 2, row }))
    m.refreshStats()
    expect(m.bond.deploy()).toBe(true)
    return { scene, m, units, team }
}
it("reserves both physical slots or neither", () => {
    const geometry = { ...g, cols: 3, rows: 4 },
        center = { col: 1, row: 3 }
    expect(formationFor(geometry, [], center)).toHaveLength(2)
    expect(formationFor(geometry, [{ boardX: 32, boardY: 224 }], center)).toBeUndefined()
})
it("buys a donor on a full classic board without displacing the unrelated level-three trio", () => {
    const { scene } = board()
    const queue: Array<{ onComplete?: () => void }> = []
    Object.defineProperties(scene, {
        arena: { value: undefined },
        isHydratingSavedRun: { value: false },
        playerGold: { value: 100, writable: true },
        runPersistence: { value: { batch: (f: () => unknown) => f(), request: vi.fn(), repair: vi.fn() } },
    })
    Object.assign(scene, {
        canPrepare: () => true,
        changePlayerGold: (gold: number) => (scene.playerGold = gold),
        savePlayerCharacters: vi.fn(),
        invalidateCharacterCount: vi.fn(),
        audioDirector: undefined,
        tweens: { killTweensOf: vi.fn(), add: (t: (typeof queue)[number]) => queue.push(t) },
        input: { setDraggable: vi.fn() },
    })
    const team = (scene.playerTeam = new PlayerTeam(scene, true))
    // Phaser removes destroyed children and destroys them on clear(true,true); StubGroup does neither.
    for (const group of [team, team.minions]) {
        const add = group.add.bind(group)
        Object.assign(group, {
            add: (c: Character) => {
                c.once("destroy", () => group.remove(c))
                return add(c)
            },
        })
    }
    const clear = team.minions.clear.bind(team.minions)
    Object.assign(team.minions, {
        clear: () => {
            for (const pet of team.minions.getChildren()) {
                pet.destroy()
                Object.assign(pet, { scene: undefined })
            }
            return clear()
        },
    })
    const heroes = [1, 1, 2, 2, 3].map((level, i) => {
        const u = CharacterRegistry.create("silvano", scene, `hero${i}`) as Silvano
        u.levelUpTo(level)
        team.add(u)
        return u
    })
    const last = heroes[4],
        item = ItemRegistry.create("rabadon", scene)
    last.equipment.attach(item)
    last.refreshStats()
    const positions = () => [last, ...last.bond.beasts].map((u) => [u.boardX, u.boardY])
    const before = positions()
    expect(new Set(team.getChildren(true).map((u) => `${u.boardX}:${u.boardY}`)).size).toBe(15)
    expect(team.getChildren(true)).toHaveLength(15)
    team.store.items = [{ character: CharacterRegistry.definition("silvano").offerDto("offer", 1), cost: 1, sold: false }]
    expect(team.store.buyAutomatic("offer", 0)).toMatchObject({ merge: true })
    team.normalizeBoardPlacements()
    expect(team.getById("offer")).toMatchObject({ boardX: 0, boardY: 0 })
    expect(positions()).toEqual(before)
    while (queue.length) queue.shift()!.onComplete?.()
    expect(team.bench.characters).toHaveLength(0)
    expect(team.getChildren().map((u) => u.level)).toEqual([3, 3])
    expect(team.contains(last)).toBe(true)
    expect(positions()).toEqual(before)
    expect(last.items.has(item)).toBe(true)
    for (const pet of last.bond.beasts) expect([...pet.items].map((i) => i.key)).toEqual([item.key])
    expect(team.getChildren(true)).toHaveLength(6)
})
it("renews the call on two normal mana cycles and adds grief once when the master falls", () => {
    const { m, u, v, enemy, effects } = battle(3)
    const spent: number[] = [],
        before: number[] = []
    const cast = m.startCastingAbility.bind(m)
    vi.spyOn(m, "startCastingAbility").mockImplementation(() => {
        before.push(m.mana)
        cast()
        spent.push(m.mana)
    })
    const speed = u.getAttackingSpeed(),
        ad = v.attackDamage
    m.regenMana(0)
    expect(before).toEqual([])
    for (let i = 0; i < 2; i++) {
        for (let n = 0; n < 2000 && spent.length === i; n++) m.regenMana(20)
        expect(before[i]).toBe(m.maxMana)
        expect(spent[i]).toBe(0)
        expect(u.getAttackingSpeed()).toBeCloseTo(speed * (1 + u.call / 100))
    }
    expect(new Set(effects.filter((f) => "effect" in f && f.effect === "call")).size).toBe(2)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(v.attackDamage).toBeGreaterThan(ad)
    const after = v.attackDamage
    u.takeDamage(u.maxHealth * 3, enemy, "normal")
    expect(v.attackDamage).toBe(after)
    v.selfUpdate(v.remaining)
    expect(v.call).toBe(0)
    expect(v.mourning).toBe(true)
    expect(v.attackDamage).toBe(after)
})
it("the raven ignores area damage aloft, dives twice through regeneration and exposes itself", () => {
    const { u, enemy, effects } = battle(5)
    const text = vi.spyOn(numbers, "showDamageText")
    expect(u.name).toBe("pastor_raven")
    const hp = u.health
    u.takeDamage(20, enemy, "normal")
    expect(u.health).toBe(hp)
    expect(u.canBeTargeted).toBe(false)
    for (let n = 0; n < 2; n++) {
        const before = enemy.health,
            index = effects.length
        text.mockClear()
        for (let i = 0; i < 1000 && enemy.health === before; i++) u.update(20 * i, 20)
        expect(enemy.health).toBeLessThan(before)
        expect(text).toHaveBeenCalledTimes(1)
        expect(effects.slice(index)).toHaveLength(1)
        expect(u.canBeTargeted).toBe(true)
        const exposed = u.health
        u.takeDamage(10, enemy, "normal")
        expect(u.health).toBeLessThan(exposed)
    }
    expect(new Set(effects).size).toBe(2)
    text.mockRestore()
})
it("an inherited bow accelerates both natural dives without shortening recovery", () => {
    const runs = [false, true].map((equipped) => {
        const { m, u, v, enemy, scene, effects } = battle(5)
        if (!(u instanceof OmenRaven)) throw Error("wrong formation")
        if (equipped) {
            const item = ItemRegistry.create("bow", scene)
            item.id = "bow"
            m.equipment.attach(item)
            m.refreshStats()
        }
        const initial = [u.energy, v.energy]
        let now = 0
        const charges: { now: number; before: number; after: number }[] = []
        const spend = u.spendResource.bind(u)
        vi.spyOn(u, "spendResource").mockImplementation((value) => {
            const before = u.energy
            const ok = spend(value)
            charges.push({ now, before, after: u.energy })
            return ok
        })
        const basic = vi.spyOn(u, "startAttack")
        const text = vi.spyOn(numbers, "showDamageText")
        const impacts = []
        const step = () => u.update((now += 20), 20)
        const first = ((u.maxEnergy - u.energy) * 1000) / ((u.energyPerSecond * u.getAttackingSpeed()) / u.baseAttackSpeed)
        step()
        const energyPerStep = u.energy - initial[0]
        while (now + 20 < first - 1e-6) step()
        u.update(now, 0)
        expect(charges).toHaveLength(0)
        for (let i = 0; i < 2; i++) {
            const hp = enemy.health,
                index = effects.length
            text.mockClear()
            for (let n = 0; n < 1000 && hp === enemy.health; n++) step()
            expect(charges[i]).toMatchObject({ before: u.maxEnergy, after: 0 })
            expect(enemy.health).toBeLessThan(hp)
            expect(text).toHaveBeenCalledTimes(1)
            expect(effects.length - index).toBe(1)
            const at = now
            for (let n = 0; n < 200 && u.canBeTargeted; n++) step()
            expect(u.canBeTargeted).toBe(false)
            impacts.push({ at, damage: hp - enemy.health, effects: effects.length - index, recovery: now - at })
        }
        expect(basic).not.toHaveBeenCalled()
        expect(new Set(effects).size).toBe(2)
        text.mockRestore()
        return {
            items: [...u.items].map((item) => item.key),
            initial,
            base: u.baseAttackSpeed,
            speed: u.getAttackingSpeed(),
            call: u.call,
            grief: u.mourning,
            stepMs: 20,
            energyPerStep,
            charges,
            impacts,
        }
    })
    for (const i of [0, 1]) {
        expect(runs[1].charges[i].now).toBeLessThan(runs[0].charges[i].now)
        expect(runs[1].impacts[i].recovery).toBe(runs[0].impacts[i].recovery)
    }
    if (process.env.SILVANO_EVIDENCE) {
        const path = "docs/evidence/gri-264/v2/energia.json"
        const report = { id: process.env.SILVANO_EVIDENCE, runs }
        writeFileSync(path, JSON.stringify(report, null, 2) + "\n")
        expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(report)
    }
})
it("both wolves land independent Rakes through their basic attacks", () => {
    const { u, v, enemy, attack } = battle(4)
    for (const wolf of [u, v]) {
        wolf.teleportTo(enemy.x + 12, enemy.y)
        expect(wolf.name).toBe("pastor_wolf")
        for (let i = 0; i < 20 && wolf.rage < wolf.maxRage; i++) attack(wolf)
        expect(wolf.rage).toBe(wolf.maxRage)
        attack(wolf)
        expect(wolf.rage).toBe(0)
    }
    expect([...enemy.statusEffects].map((e) => e.user)).toEqual([u, v])
    const hp = enemy.health
    enemy.selfUpdate(100)
    expect(enemy.health).toBeLessThan(hp)
})
it("bear takes damage to charge the frontal sweep and hits across the front", () => {
    const { u, enemy, attack, addEnemy, scene } = battle(3)
    const second = addEnemy(MonsterRegistry.create("skeleton", scene), enemy.x + 56, enemy.y)
    Object.assign(second.body, { x: second.x - 10, y: second.y - 10, width: 20, height: 20 })
    const outside = addEnemy(MonsterRegistry.create("skeleton", scene), enemy.x + 3 * scene.grid.cellW, enemy.y)
    Object.assign(outside.body, { x: outside.x - 10, y: outside.y - 10, width: 20, height: 20 })
    const hp = second.health
    const outsideHp = outside.health
    for (let i = 0; i < 20 && u.rage < u.maxRage; i++) u.takeDamage(u.maxHealth / 10, enemy, "normal")
    expect(u.rage).toBe(u.maxRage)
    attack(u)
    expect(second.health).toBeLessThan(hp)
    expect(enemy.health).toBeLessThan(enemy.maxHealth)
    expect(outside.health).toBe(outsideHp)
    expect(u.rage).toBe(0)
})
it("launches from the staff and deals physical damage on projectile contact", () => {
    const { m, enemy, playAnimation, resolveProjectiles, overlaps } = battle(4)
    m.target = enemy
    const hp = enemy.health
    m.startAttack()
    playAnimation(m)
    const shot = overlaps.find((o) => o.projectile instanceof NatureBolt)?.projectile
    expect(shot?.active).toBe(true)
    expect(enemy.health).toBe(hp)
    resolveProjectiles()
    expect(enemy.health).toBeLessThan(hp)
    expect(shot?.active).toBe(false)
})
it("retains full mana without living beasts", () => {
    const { m, u, v, enemy } = battle(3)
    for (const pet of [u, v]) pet.takeDamage(pet.maxHealth * 3, enemy, "normal")
    const cast = vi.spyOn(m, "castAbility")
    for (let n = 0; n < 2000 && m.mana < m.maxMana; n++) m.regenMana(20)
    expect(m.mana).toBe(m.maxMana)
    expect(cast).not.toHaveBeenCalled()
})
it("applies the real Druid count and Feral changes separately to each bear", () => {
    const { m, u, v, enemy, addPlayer, scene } = battle(3)
    const other = addPlayer(CharacterRegistry.create("helyna", scene, "ally"))
    const druid = new DruidTrait(["silvano", "helyna"]),
        feral = new FeralTrait(["silvano", "helyna"])
    for (const trait of [druid, feral]) trait.startApplying([m, other])
    Object.assign(m.team, { activeTraits: [druid, feral] })
    m.refreshStats()
    expect(druid.druidsCount).toBe(2)
    expect(u.maxHealth).toBeGreaterThan(u.baseMaxHealth)
    expect(u.attackDamage).toBe(v.attackDamage)
    for (let n = 0; n < 30 && u.health / u.maxHealth > 0.25; n++) u.takeDamage(u.maxHealth * 0.06, enemy, "normal")
    expect(u.active).toBe(true)
    expect(u.attackDamage).toBeGreaterThan(v.attackDamage)
    expect(feral.isThreatened(u)).toBe(true)
    expect(feral.isThreatened(v)).toBe(false)
})
it("keeps the round alive in flight, then offers the last raven to a normal enemy attack", () => {
    const { m, u, v, enemy, playerTeam, playAnimation } = battle(5)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(playerTeam.isWiped()).toBe(false)
    enemy.newTarget()
    expect(enemy.target).toBeFalsy()
    for (const pet of [u, v]) {
        for (let i = 0; i < 1000 && !pet.canBeTargeted; i++) pet.update(i * 20, 20)
        enemy.teleportTo(pet.x, pet.y + 10)
        enemy.newTarget()
        expect(enemy.target).toBe(pet)
        const before = pet.health
        enemy.withTargetUpdate()
        playAnimation(enemy)
        expect(pet.health).toBeLessThan(before)
        for (let n = 0; n < 100 && pet.active; n++) {
            enemy.withTargetUpdate()
            playAnimation(enemy)
        }
        expect(pet.active).toBe(false)
    }
    expect(playerTeam.isWiped()).toBe(true)
})
it("lets the last flying pair finish the enemy after Silvano falls", () => {
    const { m, u, v, enemy, enemyTeam } = battle(5)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    enemy.health = 1
    for (let i = 0; i < 1000 && enemy.active; i++) for (const pet of [u, v]) pet.update(i * 20, 20)
    expect(enemyTeam.isWiped()).toBe(true)
})
it("keeps a dead slot closed during companion combat and replaces it once on disengagement", () => {
    const { m, u, v, enemy, scene } = battle(3)
    let now = 0
    Object.assign(scene, {
        combatClock: {
            get nowMs() {
                return now
            },
        },
    })
    const gear = Object.create(AdventureEquipment.prototype) as AdventureEquipment
    for (const actor of [m, u, v]) actor.adventureCombat = new AdventureCombatState(actor, () => {})
    v.adventureCombat!.contact(enemy)
    expect(m.adventureCombat!.fighting).toBe(true)
    u.takeDamage(3 * u.maxHealth, enemy, "normal")
    m.bond.explore(false, gear)
    expect(m.bond.beasts[0]).toBe(u)
    now += DISENGAGE_MS + 1
    for (const actor of [m, u, v]) actor.adventureCombat!.advance()
    m.bond.explore(true, gear)
    expect(m.bond.beasts[0]).toBe(u)
    m.bond.explore(false, gear)
    const pair = [...m.bond.beasts]
    expect(pair).toHaveLength(2)
    expect(pair).toContain(v)
    expect(pair).not.toContain(u)
    m.bond.explore(false, gear)
    expect(m.bond.beasts).toEqual(pair)
})
it("locks species to the shepherd and preserves independent positions", () => {
    const { m, units, team } = board()
    expect(units.map((u) => u.name)).toEqual(["pastor_bear", "pastor_bear"])
    team.placeAt(units[0], cellToCenter(g, { col: 4, row: 5 }))
    m.bond.remember()
    const formation = m.getDto().formation
    for (const [row, name] of [
        [4, "pastor_wolf"],
        [5, "pastor_raven"],
    ] as const) {
        team.placeAt(m, cellToCenter(g, { col: 2, row }))
        m.bond.deploy()
        m.bond.deploy()
        expect(units.map((u) => u.name)).toEqual([name, name])
        expect(m.getDto().formation).toEqual(formation)
    }
    m.destroy()
    expect(units).toHaveLength(0)
})
it("replicates the host's raven charge and atlas frame after an Adventure equipment rebuild", () => {
    const { m, u, v, scene } = battle(5)
    const map = new DungeonLayout(20, 12, 0)
    map.carve(1, 1, 18, 10)
    m.control = new AdventureCompanion(m, new AdventureEncounter("test", "host"), new DungeonNavigation(new DungeonGeometry(map)), 0)
    m.stance = "back"
    const item = ItemRegistry.create("bow", scene, true)
    item.id = "bow"
    item.expedition = { spent: false, preview: false, elapsed: 0, hits: 0 }
    m.equipment.attach(item)
    m.bond.sync(Object.create(AdventureEquipment.prototype) as AdventureEquipment)
    const host = new AdventureA10Events(scene, [m])
    for (const bird of [u, v]) {
        // The Phaser stub doesn't resolve the animation to a texture frame.
        Object.assign(bird, {
            id: `summon:${bird.slot}`,
            visible: true,
            alpha: 1,
            texture: { key: "pastor_raven-rig" },
            frame: { name: `walking_left_${bird.slot}` },
        })
        const initial = bird.energy
        bird.update(100, 100)
        expect(bird.energy - initial).toBeGreaterThan(bird.energyPerSecond / 10)
    }
    const packet = JSON.parse(JSON.stringify(host.capture()))
    const peer = summonPeer()
    peer.apply(packet)
    for (const bird of [u, v]) {
        const entry = peer.minions.get(bird.id)!
        expect(entry.unit).toMatchObject({ frame: bird.frame.name, energy: bird.energy })
        expect(entry.resourceBar?.scaleX).toBeCloseTo(bird.energy / bird.maxEnergy)
    }
})

function summonPeer() {
    const guest = createCreatureScene({ state: "fighting" }).scene
    const owner = CharacterRegistry.create("silvano", guest, "guest")
    const display = () => {
        const obj: object = new Proxy(
            { scaleX: 0, destroy: vi.fn() },
            {
                get: (target, key) =>
                    key in target
                        ? Reflect.get(target, key)
                        : (x: number) => {
                              if (key === "setScale") target.scaleX = x
                              return obj
                          },
            },
        )
        return obj
    }
    Object.assign(guest, {
        textures: { exists: () => true, get: () => ({ has: () => true }) },
        add: { sprite: display, rectangle: display },
    })
    return new AdventureA10Events(guest, [owner])
}

it.each([3, 4])("displays each beast's rage and the spend on the guest for row %i", (row) => {
    const { scene, m, u, v, attack, enemy } = battle(row)
    const host = new AdventureA10Events(scene, [m])
    const peer = summonPeer()
    for (const beast of [u, v]) {
        Object.assign(beast, {
            id: `summon:${beast.slot}`,
            visible: true,
            alpha: 1,
            texture: { key: beast.name },
            frame: { name: "idle_down_0" },
        })
    }
    const send = () => peer.apply(JSON.parse(JSON.stringify(host.capture())))
    for (let i = 0; i < 20 && u.rage < u.maxRage; i++) {
        if (row === 3) u.takeDamage(u.maxHealth / 10, enemy, "normal")
        else attack(u)
    }
    send()
    const bar = peer.minions.get(u.id)!.resourceBar!
    expect(peer.minions.get(u.id)?.unit.resource).toEqual({ type: "rage", value: u.maxRage, max: u.maxRage })
    expect(bar.scaleX).toBe(1)
    expect(peer.minions.get(v.id)?.resourceBar?.scaleX).toBe(0)
    const hp = enemy.health
    attack(u)
    enemy.selfUpdate(100)
    expect(enemy.health).toBeLessThan(hp)
    send()
    expect(bar.scaleX).toBe(0)
    peer.apply({ minions: [], beams: [], chains: [] })
    expect(bar.destroy).toHaveBeenCalledOnce()
})
const inherited = [
    { key: "bloodthirster", id: "sword" },
    { key: "guinsoo", id: "blade" },
]
function crossThreshold(wolf: Creature, enemy: Creature) {
    const threshold = wolf.maxHealth * BLOODTHIRSTER_THRESHOLD
    for (let i = 0; i < 50 && wolf.health > threshold; i++) wolf.takeDamage(wolf.maxHealth * 0.05, enemy, "normal")
    expect(wolf.health).toBeGreaterThan(0)
    expect(wolf.health).toBeLessThanOrEqual(threshold)
    return wolf.shield
}

it.each(["stable", "legacy"])("restores a spent shield and earned bonuses across human attempts (%s)", (format) => {
    const { m, u, enemy, gear, attack, frame } = expedition(4, "first")
    const equipped = [inherited[0], { key: "lichbane", id: "blade" }, { key: "archangelstaff", id: "staff" }]
    gear.sync(m, equipped)
    for (let i = 0; i < 20 && u.rage < u.maxRage; i++) attack(u)
    expect(u.rage).toBe(u.maxRage)
    attack(u)
    expect(u.rage).toBe(0)
    expect(u.pendingAttackBonuses.size).toBe(1)
    expect(enemy.health).toBeLessThan(enemy.maxHealth)
    expect(crossThreshold(u, enemy)).toBeGreaterThan(0)
    frame()
    const items = [...u.items].map((i) => ({
        id: i.id,
        hits: i.expedition!.hits,
        elapsed: i.expedition!.elapsed,
        armed: u.pendingAttackBonuses.has(i.scopeKey),
    }))
    expect(items.some((i) => i.hits > 0)).toBe(true)
    expect(items.some((i) => i.elapsed > 0)).toBe(true)
    const state = JSON.parse(
        JSON.stringify(
            {
                name: u.name,
                id: u.id,
                x: u.x,
                y: u.y,
                items,
                summon: summonState(u, new Map([[m, "silvano"]]), 0),
            },
            (_key, value) => (format === "legacy" && typeof value === "string" ? value.replace(/^beast:silvano:/, `${m.id}:`) : value),
        ),
    )
    const next = expedition(4, "second")
    next.m.bond.clear()
    next.gear.sync(next.m, equipped)
    const units = new Map<string, Creature>([["silvano", next.m]])
    restoreSummon(state, units)
    const restored = units.get(state.id)!
    next.gear.rebuild(restored)
    restoreItemProgress(restored, state.items)
    next.gear.rebuild(restored)
    expect(next.m.id).not.toBe(m.id)
    expect(restored.pendingAttackBonuses.size).toBe(1)
    expect([...restored.items].map((i) => i.expedition!.hits)).toEqual(items.map((i) => i.hits))
    expect([...restored.items].map((i) => i.expedition!.elapsed)).toEqual(items.map((i) => i.elapsed))
    expect(crossThreshold(restored, next.enemy)).toBe(0)
})

it("keeps the floor charge through a stance swap and a death, independently by slot", () => {
    const { m, u, gear, enemy, frame, clock } = expedition(4, "swap")
    gear.sync(m, inherited)
    expect(crossThreshold(u, enemy)).toBeGreaterThan(0)
    const sources = checkpointSources({
        seats: [{ hero: "silvano", wallet: { inventory: [], equipped: inherited } }],
        members: [],
    } as Save)
    expect(gear.consumed.filter((id) => sources.has(id))).toHaveLength(1)
    const leave = () => {
        clock.nowMs += DISENGAGE_MS + 1
        frame()
        frame()
    }
    leave()
    m.stance = "back"
    frame()
    expect(m.bond.beasts[0].name).toBe("pastor_raven")
    m.stance = "middle"
    frame()
    const [wolf, other] = m.bond.beasts
    expect(wolf.name).toBe("pastor_wolf")
    expect(crossThreshold(wolf, enemy)).toBe(0)
    wolf.takeDamage(wolf.maxHealth * 3, enemy, "normal")
    leave()
    const revived = m.bond.beasts.find((b) => b.slot === wolf.slot)!
    expect(revived).not.toBe(wolf)
    expect(crossThreshold(revived, enemy)).toBe(0)
    expect(crossThreshold(other, enemy)).toBeGreaterThan(0)
    expect([...m.items].every((item) => !item.expedition?.spent)).toBe(true)
})

it("restores Bloodthirster consumption by wolf before applying inherited items", () => {
    const { m, enemy, scene } = battle(4)
    const gear = Object.create(AdventureEquipment.prototype) as AdventureEquipment
    const map = new DungeonLayout(20, 12, 0)
    map.carve(1, 1, 18, 10)
    m.control = new AdventureCompanion(m, new AdventureEncounter("test", "host"), new DungeonNavigation(new DungeonGeometry(map)), 0)
    m.stance = "middle"
    const item = ItemRegistry.create("bloodthirster", scene, true)
    item.id = "sword"
    item.expedition = { spent: false, preview: false, elapsed: 0, hits: 0 }
    m.equipment.attach(item)
    m.bond.sync(gear)
    const cross = (wolf: Creature) => {
        const threshold = wolf.maxHealth * BLOODTHIRSTER_THRESHOLD
        for (let i = 0; i < 50 && wolf.health > threshold; i++) wolf.takeDamage(wolf.maxHealth * 0.05, enemy, "normal")
        expect(wolf.health).toBeGreaterThan(0)
        expect(wolf.health).toBeLessThanOrEqual(threshold)
        return wolf.shield
    }
    expect(cross(m.bond.beasts[0])).toBeGreaterThan(0)
    const ids = new Map<Creature, string>([[m, m.id]])
    const saved = m.bond.beasts.map((u) =>
        JSON.parse(JSON.stringify({ name: u.name, id: u.id, x: u.x, y: u.y, summon: summonState(u, ids, 0) })),
    )
    m.bond.clear()
    const units = new Map<string, Creature>([[m.id, m]])
    for (const a of saved) restoreSummon(a, units)
    m.bond.sync(gear)
    expect(cross(m.bond.beasts[0])).toBe(0)
    expect(cross(m.bond.beasts[1])).toBeGreaterThan(0)
    expect(item.expedition.spent).toBe(false)
})
it("removes the feral reaction from both bears when Helyna leaves the party", () => {
    const { m, u, v, scene, addPlayer, enemy } = battle(3)
    const gear = Object.create(AdventureEquipment.prototype) as AdventureEquipment
    const other = addPlayer(CharacterRegistry.create("helyna", scene, "ally"))
    rebuild(m.team, [m, other], gear)
    const feral = m.team.activeTraits.find((t) => t instanceof FeralTrait)!
    expect(feral.wasMember(u)).toBe(true)
    m.team.remove(other)
    const next = addPlayer(CharacterRegistry.create("arthas", scene, "new"))
    rebuild(m.team, [m, next], gear)
    expect(m.team.activeTraits.some((t) => t.name === "Feral")).toBe(false)
    for (const pet of [u, v]) {
        const ad = pet.attackDamage
        for (let n = 0; n < 30 && pet.health > pet.maxHealth * 0.25; n++) pet.takeDamage(pet.maxHealth * 0.06, enemy, "normal")
        expect(pet.active).toBe(true)
        expect(pet.health).toBeLessThanOrEqual(pet.maxHealth * 0.25)
        expect(pet.attackDamage).toBe(ad)
        expect(feral.isThreatened(pet)).toBe(false)
    }
})
it("moves a pursuing wolf faster after grief and still applies the web once", () => {
    const { m, u, scene, enemy, addPlayer } = battle(4)
    addPlayer(CharacterRegistry.create("arthas", scene, "ally"))
    const map = new DungeonLayout(20, 12, 0)
    map.carve(1, 1, 18, 10)
    const ai = new AdventureCompanion(u, new AdventureEncounter("test", "host"), new DungeonNavigation(new DungeonGeometry(map)), 0)
    ai.leader = m
    u.control = ai
    Object.assign(scene, {
        combatClock: { nowMs: 1, frameDeltaMs: 16 },
        combatProximity: { queryCircle: () => [enemy], queryAvoidanceNeighbors: () => [], invalidate: vi.fn() },
    })
    u.teleportTo(200, 200)
    m.teleportTo(200, 200)
    enemy.teleportTo(390, 200)
    const step = () => {
        ai.decide()
        expect(u.target).toBe(enemy)
        const x = u.x
        u.setPosition(x + u.body.velocity.x * 0.016, u.y + u.body.velocity.y * 0.016)
        return u.x - x
    }
    const base = step()
    expect(base).toBeGreaterThan(0)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(step()).toBeCloseTo(base * u.travelMultiplier)
    expect(u.travelMultiplier).toBeGreaterThan(1)
    u.webbed = true
    expect(step()).toBeCloseTo((base * u.movementSpeed) / u.speed)
    u.rooted = true
    expect(step()).toBe(0)
})
it("both ravens round an L-shaped corridor and resume circling Silvano without crossing walls", () => {
    const { m, u, v, scene, enemy } = battle(5)
    enemy.setActive(false)
    const map = new DungeonLayout(18, 16, 0)
    map.carve(1, 2, 13, 3)
    map.carve(11, 2, 3, 12)
    const nav = new DungeonNavigation(new DungeonGeometry(map))
    const encounter = new AdventureEncounter("corridor", "host")
    const clock = { nowMs: 0, frameDeltaMs: 20 }
    Object.assign(scene, { combatClock: clock })
    Object.defineProperty(scene, "arenaBounds", { value: undefined })
    const end = world({ x: 12, y: 12 })
    m.teleportTo(end.x, end.y)
    const birds = [u, v].map((bird, slot) => {
        if (!(bird instanceof OmenRaven)) throw Error("expected raven")
        const ai = new AdventureCompanion(bird, encounter, nav, slot)
        ai.leader = m
        bird.control = ai
        const start = world({ x: 2 + slot, y: 3 })
        bird.teleportTo(start.x, start.y)
        Object.assign(bird, { width: 32, height: 32, originX: 0.5, originY: 0.5 })
        const body = bodyExtentsOf(bird)
        expect(nav.clear(bird, m, body)).toBe(false)
        expect(nav.route(bird, m, body).reached).toBe(true)
        return { bird, body, sides: new Set<number>() }
    })
    while (clock.nowMs < 12000) {
        clock.nowMs += clock.frameDeltaMs
        for (const { bird, body, sides } of birds) {
            const from = { x: bird.x, y: bird.y }
            bird.update(clock.nowMs, clock.frameDeltaMs)
            expect(nav.clear(from, bird, body)).toBe(true)
            expect(Math.hypot(bird.x - from.x, bird.y - from.y)).toBeLessThanOrEqual(
                (bird.movementSpeed * clock.frameDeltaMs) / 1000 + 1e-6,
            )
            if (clock.nowMs > 9000) {
                expect(Math.hypot(bird.x - m.x, bird.y - m.y)).toBeLessThan(tile)
                sides.add(Math.sign(bird.x - m.x))
            }
        }
    }
    for (const { sides } of birds) expect(sides).toEqual(new Set([-1, 1]))
})
it("circles after the master's death and shows folded then opening wings through a real dive", () => {
    const { m, u, enemy, lastPlay } = battle(5)
    if (!(u instanceof OmenRaven)) throw Error("expected raven")
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    const x = u.x,
        hp = enemy.health
    u.update(20, 20)
    expect(u.x).not.toBe(x)
    expect(lastPlay(u)).toContain("-walking-")
    for (const phase of ["dive", "recover", "rise", "orbit"]) {
        for (let i = 0; i < 500 && u.phase !== phase; i++) u.update(i * 20, 20)
        expect(u.phase).toBe(phase)
        expect(u.canBeTargeted).toBe(phase !== "orbit")
        expect(lastPlay(u)).toContain(phase === "rise" ? "-casting-" : phase === "orbit" ? "-walking-" : "-attacking1-")
        if (phase !== "dive") expect(enemy.health).toBeLessThan(hp)
    }
})
it("only the attacking wolf earns its inherited Guinsoo stack", () => {
    const { m, u, v, scene, attack } = battle(4)
    const item = ItemRegistry.create("guinsoo", scene)
    item.id = "blade"
    m.equipment.attach(item)
    m.refreshStats()
    const speeds = [m.attackSpeed, u.attackSpeed, v.attackSpeed]
    attack(u)
    expect(u.attackSpeed).toBeGreaterThan(speeds[1])
    expect(v.attackSpeed).toBe(speeds[2])
    expect(m.attackSpeed).toBe(speeds[0])
})
it("mirrors items into distinct scopes without changing the originals", () => {
    const { m, units, scene } = board()
    const item = ItemRegistry.create("rabadon", scene, true)
    item.id = "hat"
    item.inherited = true
    m.equipment.attach(item)
    m.refreshStats()
    const copies = units.map((u) => [...u.items][0])
    expect(new Set([item, ...copies]).size).toBe(3)
    const ap = units[0].abilityPower
    m.refreshStats()
    expect(units[0].abilityPower).toBe(ap)
    expect([...units[0].items][0]).toBe(copies[0])
    m.equipment.detach(item)
    m.refreshStats()
    expect(units[0].abilityPower).toBeLessThan(ap)
    expect(units[1].items.size).toBe(0)
})
