import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (o, k) => k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k), has: () => true,
}))
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureBoss } from "../../src/game/systems/Adventure/Expedition/AdventureBoss"
import { heroFactor, scaleEnemy, royalStrikes, royalDamageLimit } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { patterns } from '../../src/game/systems/Adventure/Expedition/SanctuaryAttacks'
import { dungeons, type DungeonTheme } from '../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry'

it.each(Object.keys(dungeons) as DungeonTheme[])('aumenta o primeiro golpe de %s sem repetir o impacto ao retomar', theme => {
    let previous = 0
    for (let humans = 1; humans <= 4; humans++) {
        const { scene } = createCreatureScene({ state: 'fighting' })
        Object.assign(scene, { floor: 1 })
        const u = MonsterRegistry.create(dungeons[theme].boss, scene)
        scaleEnemy(u, 1, humans, 0, true)
        u.refreshStats()
        u.minDamageMultiplier = u.maxDamageMultiplier = 1
        u.critChance = 0
        u.setPosition(0, 0)
        const target = CharacterRegistry.create('arthas', scene, 'hero')
        target.refreshStats()
        target.setPosition(10, 0)
        const create = () => new AdventureBoss(u, new AdventureEncounter('boss', 'host'), [], patterns[theme])
        const boss = create()
        boss.center = {x:0,y:0}
        boss.tick(boss.snapshot().cooldown, [target])
        boss.tick(boss.strike!.duration / 2, [target])
        const restored = create()
        restored.resume(boss.snapshot())
        expect(restored.strike).toEqual(boss.strike)
        restored.tick(restored.strike!.remaining - 1, [target])
        expect(target.health).toBe(target.maxHealth)
        restored.tick(1, [target])
        const damage = target.maxHealth - target.health
        expect(damage).toBeGreaterThan(previous)
        expect(damage).toBeLessThanOrEqual(royalDamageLimit(1))
        previous = damage
        restored.tick(1, [target])
        expect(target.maxHealth - target.health).toBe(damage)
    }
})

it("anuncia e executa uma investida no primeiro slot com teto próprio", () => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const king = MonsterRegistry.create("skeleton_king", scene)
    const target = CharacterRegistry.create("arthas", scene, "target")
    king.refreshStats()
    target.refreshStats()
    king.setPosition(0, 0)
    target.setPosition(100, 0)
    const strip = royalStrikes.find(a => a.shape === "strip")!
    const limit = () => 5
    const boss = new AdventureBoss(king, new AdventureEncounter("king", "host"), [], [{ ...strip, limit }])
    boss.center = { x: 0, y: 0 }
    boss.tick(500, [target])
    const s = boss.strike!
    expect(s).toMatchObject({ kind: 0, shape: "strip", name: strip.name })
    expect(s.length).toBeGreaterThan(target.x)
    expect(s.points).toEqual([{ x: s.length, y: 0 }])
    const hp = target.health
    boss.tick(s.duration - 1, [target])
    expect(king.x).toBe(0)
    expect(target.health).toBe(hp)
    boss.tick(1, [target])
    expect(king.x).toBe(s.length)
    expect(hp - target.health).toBe(limit())
})

it.each([1, 10, 50])("resolve os quatro golpes no andar %i", floor => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const clock = new CombatClock()
    Object.assign(scene, { floor, combatClock: clock })
    const king = MonsterRegistry.create("skeleton_king", scene)
    scaleEnemy(king, floor, 1, 5, true)
    king.refreshStats()
    king.setPosition(0, 0)
    king.minDamageMultiplier = king.maxDamageMultiplier = 1
    king.critChance = 0
    const boss = new AdventureBoss(king, new AdventureEncounter("king", "host"), [])
    boss.center = { x: 0, y: 0 }
    const targets = ["laherce", "vania", "arthas", "maximus"].map((name, i) => {
        const u = CharacterRegistry.create(name, scene, String(i))
        const level = floor + Number(i === 0 || i === 3)
        u.setAdventureLevel(level, heroFactor(level))
        u.refreshStats()
        u.setPosition(10, 0)
        return u
    })
    // The last two units stand in the summons group; a duplicated primary must only be hit once.
    const getChildren = vi.fn((summons: boolean) => summons ? [...targets, targets[0]] : targets.slice(0, 2))
    Object.assign(scene, {playerTeam: {contains: () => false, getChildren, minions: {}}})
    const advance = (ms: number) => {
        while (ms > 0) {
            const step = Math.min(20, ms)
            clock.advance(step)
            boss.tick(clock.frameDeltaMs)
            ms -= step
        }
    }
    const basic = vi.fn()
    targets[0].on("basic-attack-taken", basic)
    for (const mode of ["normal", "critical", "boundary"]) for (const [kind, attack] of royalStrikes.entries()) {
        king.setPosition(0, 0)
        for (const u of targets) {
            u.setPosition(10, 0)
            u.canBeTargeted = true
            u.revivalProtectionUntil = 0
        }
        king.critChance = mode === "critical" ? 100 : 0
        king.minDamageMultiplier = king.maxDamageMultiplier = mode === "critical" ? 1.2 : 1
        if (mode === "critical") king.health = king.maxHealth / 3
        for (let i = 0; i < 120 && !boss.strike; i++) advance(20)
        const s = boss.strike!
        expect(s.kind).toBe(kind)
        expect(s.duration).toBe(attack.duration)
        if (mode === "boundary") targets[2].setPosition(900, 900)
        const start = clock.nowMs
        advance(s.duration - 1)
        for (const u of targets) expect(u.health).toBe(u.maxHealth)
        if (mode === "boundary") {
            const x = kind === 3 ? s.length : s.points[0].x + s.radius
            targets[0].setPosition(x, 0)
            targets[1].setPosition(x + 0.01, 0)
            targets[2].setPosition(10, 0)
            targets[2].canBeTargeted = false
            targets[2].shield = 10
            targets[3].revivalProtectionUntil = clock.nowMs + 10
        }
        basic.mockClear()
        advance(1)
        expect(clock.nowMs - start).toBe(s.duration)
        expect(getChildren).toHaveBeenLastCalledWith(true, true)
        expect(boss.strike).toBeUndefined()
        expect(basic).toHaveBeenCalledTimes(attack.basic ? 1 : 0)
        const base = (attack.basic ? king.attackDamage : king.abilityPower) * attack.factor
        const raw = mode === "critical" ? Math.min(base * king.critDamageMultiplier * 1.2, royalDamageLimit(floor)) : base
        for (const [i, u] of targets.entries()) {
            const expected = mode !== "boundary" ? raw * (1 - u.armor / 100) : [raw, 0, raw - 10, 0][i]
            expect(u.maxHealth - u.health, `${mode} ${attack.name} ${u.name}`).toBeCloseTo(expected)
            expect(u.health).toBeGreaterThan(0)
            expect(u.shield).toBe(0)
            u.health = u.maxHealth
        }
    }
    for (const cause of ["frozen", "dead"]) {
        king.setPosition(0, 0)
        king.frozen = false
        targets[0].setPosition(10, 0)
        for (let i = 0; i < 120 && !boss.strike; i++) advance(20)
        const remaining = boss.strike!.remaining
        if (cause === "dead") king.health = 0
        else king.frozen = true
        advance(remaining)
        expect(boss.strike).toBeUndefined()
        expect(targets[0].health).toBe(targets[0].maxHealth)
    }
})
