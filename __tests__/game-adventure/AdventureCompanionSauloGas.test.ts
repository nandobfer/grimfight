import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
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
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Creature } from "../../src/game/creature/Creature"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"
import { DungeonLayout, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { EventBus } from "../../src/game/tools/EventBus"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_DOT_TICK_RATE_MS, SAULO_GAS_RADIUS } from "../../src/game/creature/classes/SauloPoisonGas"
import { segmentGap } from "../../src/game/systems/Adventure/Heroes/AdventureSpecialActions"
import { distance } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import type { Point } from "../../src/game/systems/Adventure/AdventureTypes"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

const frameMs = 1000 / 60

/** A real Saulo recruited as companion, against real skeletons, stepped in the game's frame order. */
function field(enemyTiles: Point[], options: { saulo?: Point; leader?: Point; shift?: Point[] } = {}) {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const events = new EventEmitter()
    const clock = new CombatClock()
    Object.assign(scene, { events, combatClock: clock })
    const start = world(options.saulo ?? { x: 3, y: 5 })
    const saulo = addPlayer(CharacterRegistry.create("saulo", scene, "hero"), start.x, start.y)
    saulo.levelUpTo(training.level)
    saulo.refreshStats()
    const enemies = enemyTiles.map((p, i) => {
        const at = world(p), shift = options.shift?.[i] ?? { x: 0, y: 0 }
        const enemy = addEnemy(MonsterRegistry.create("skeleton", scene), at.x + shift.x, at.y + shift.y)
        Object.assign(enemy, { visible: true })
        return enemy
    })
    Object.assign(scene, {
        combatProximity: { queryCircle: () => enemies.filter((e) => e.active), queryAvoidanceNeighbors: () => [], invalidate() {} },
    })
    const map = new DungeonLayout(20, 12, 0)
    map.carve(1, 1, 18, 10)
    const ai = new AdventureCompanion(saulo, new AdventureEncounter("a", "p"), new DungeonNavigation(new DungeonGeometry(map)), 0)
    ai.leader = { ...world(options.leader ?? { x: 5, y: 6 }), active: true, facing: "right", speed: saulo.speed } as unknown as Creature
    saulo.control = ai
    const poison = enemies.map((e) => vi.spyOn(e, "takeDamage"))
    const gassed = (i: number) => poison[i].mock.calls.filter((call) => call[1] === saulo && call[2] === "poison" && call[5] === "Poison Gas").length
    // The game's frame: the clock, Saulo (decision and gas emission), the scene listeners (gas pulses),
    // the enemies' own status effects (poison ticks), then the physics step for his velocity.
    let now = 0
    const frame = () => {
        clock.advance(frameMs)
        now += frameMs
        saulo.update(now, frameMs)
        events.emit("update", now, frameMs)
        for (const enemy of enemies) if (enemy.active) enemy.selfUpdate(frameMs)
        const { x, y } = saulo.body.velocity
        saulo.setPosition(saulo.x + (x * frameMs) / 1000, saulo.y + (y * frameMs) / 1000)
    }
    return { saulo, enemies, ai, clock, frame, gassed }
}

const lifetime = SAULO_GAS_CLOUD_DURATION_MS + SAULO_GAS_DOT_TICK_RATE_MS * 2

it("o Saulo companheiro envenena cada inimigo que atravessa, pelo pulso e pelo tick do Poison Gas", () => {
    const { saulo, enemies, ai, frame, gassed } = field([{ x: 6, y: 5 }, { x: 8, y: 5 }])
    const before = enemies.map((e) => e.health)
    let farthest = saulo.x
    for (let t = 0; t < lifetime; t += frameMs) {
        frame()
        farthest = Math.max(farthest, saulo.x)
    }
    // He went out the other side of the group, under the companion's control.
    expect(farthest).toBeGreaterThan(enemies[1].x)
    expect(saulo.control).toBe(ai)
    enemies.forEach((enemy, i) => {
        expect(gassed(i)).toBeGreaterThan(0)
        expect(enemy.health).toBeLessThan(before[i])
    })
})

it("refaz a rota pelo alvo que para logo dentro da borda da névoa e só o dá por atravessado ao passar pelo corpo dele", () => {
    const { saulo, enemies, frame, gassed } = field([{ x: 7, y: 5 }, { x: 5, y: 7 }])
    const [victim, other] = enemies
    const lane = victim.y, edge = SAULO_GAS_RADIUS - 0.2
    const before = victim.health
    let closest = Infinity, previous = { x: saulo.x, y: saulo.y }, left = false
    for (let t = 0; t < lifetime; t += frameMs) {
        // Before Saulo gets there, the victim steps off his lane and stands just inside the gas radius of it.
        if (victim.y < lane + edge) victim.setPosition(victim.x, Math.min(lane + edge, victim.y + 4))
        frame()
        if (!left) {
            if (saulo.target === victim) closest = Math.min(closest, segmentGap(previous, saulo, victim))
            else if (saulo.target === other && closest < Infinity) left = true
        }
        previous = { x: saulo.x, y: saulo.y }
    }
    // He went through its body before turning to the other enemy, and the gas reached it.
    expect(left).toBe(true)
    expect(closest).toBeLessThanOrEqual(SAULO_GAS_RADIUS / 2)
    expect(gassed(0)).toBeGreaterThan(0)
    expect(victim.health).toBeLessThan(before)
})

it("o combate salvo depois de passar pela vítima e antes do ponto final retoma com a mesma próxima escolha", () => {
    // The other enemy is out of Saulo's sight at first, and ends up closer to the endpoint than the victim.
    const layout = [{ x: 7, y: 5 }, { x: 8, y: 5 }]
    const shift = [{ x: 0, y: 0 }, { x: 38, y: 38 }]
    const next = (f: ReturnType<typeof field>) => {
        const current = f.ai.crossing
        for (let i = 0; i < 600 && f.ai.crossing === current; i++) f.frame()
        return f.enemies.indexOf(f.saulo.target as never)
    }
    const continuous = field(layout, { shift })
    const [victim] = continuous.enemies
    for (let i = 0; i < 600 && !(continuous.ai.crossing?.passed && distance(continuous.saulo, victim) > SAULO_GAS_RADIUS); i++) continuous.frame()
    expect(continuous.saulo.target).toBe(victim)
    expect(continuous.ai.crossing?.passed).toBe(true)
    const ids = new Map<Creature, string>(continuous.enemies.map((e, i) => [e, `e${i}`]))
    const saved = JSON.parse(JSON.stringify(pendingCombat(continuous.saulo, ids, continuous.clock.nowMs)))
    const resume = (snapshot: typeof saved) => {
        const resumed = field(layout, { shift })
        resumed.saulo.setPosition(continuous.saulo.x, continuous.saulo.y)
        resumed.enemies.forEach((e, i) => e.setPosition(continuous.enemies[i].x, continuous.enemies[i].y))
        // The target comes back with the floor snapshot; the companion's crossing with the pending combat.
        resumed.saulo.target = resumed.enemies[0]
        resumeCombat(resumed.saulo, snapshot, new Map(resumed.enemies.map((e, i) => [`e${i}`, e])))
        return resumed
    }
    const resumed = resume(saved)
    expect(resumed.ai.crossing).toEqual(continuous.ai.crossing)
    const expected = next(continuous)
    expect(expected).toBe(1)
    expect(next(resumed)).toBe(expected)

    // Older snapshots without the contact record still resume the crossing in progress.
    const legacy = structuredClone(saved)
    delete legacy.companion.crossing.passed
    delete legacy.companion.crossing.past
    const old = resume(legacy)
    expect(old.ai.crossing?.end).toEqual(saved.companion.crossing.end)
    old.frame()
    expect(old.saulo.target).toBe(old.enemies[0])
})
