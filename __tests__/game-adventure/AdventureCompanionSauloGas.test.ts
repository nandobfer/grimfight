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
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_DOT_TICK_RATE_MS } from "../../src/game/creature/classes/SauloPoisonGas"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("o Saulo companheiro envenena cada inimigo que atravessa, pelo pulso e pelo tick do Poison Gas", () => {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const events = new EventEmitter()
    const clock = new CombatClock()
    Object.assign(scene, { events, combatClock: clock })
    const saulo = addPlayer(CharacterRegistry.create("saulo", scene, "hero"), world({ x: 3, y: 5 }).x, world({ x: 3, y: 5 }).y)
    saulo.levelUpTo(training.level)
    saulo.refreshStats()
    const enemies = [{ x: 6, y: 5 }, { x: 8, y: 5 }].map((p) => {
        const at = world(p)
        const enemy = addEnemy(MonsterRegistry.create("skeleton", scene), at.x, at.y)
        Object.assign(enemy, { visible: true })
        return enemy
    })
    Object.assign(scene, {
        combatProximity: { queryCircle: () => enemies.filter((e) => e.active), queryAvoidanceNeighbors: () => [] },
    })
    const map = new DungeonLayout(20, 12, 0)
    map.carve(1, 1, 18, 10)
    const ai = new AdventureCompanion(saulo, new AdventureEncounter("a", "p"), new DungeonNavigation(new DungeonGeometry(map)), 0)
    ai.leader = { ...world({ x: 5, y: 6 }), active: true, facing: "right", speed: saulo.speed } as unknown as Creature
    saulo.control = ai
    const before = enemies.map((e) => e.health)
    const poison = enemies.map((e) => vi.spyOn(e, "takeDamage"))
    // The game's frame: the clock, Saulo (decision and gas emission), the scene listeners (gas pulses),
    // the enemies' own status effects (poison ticks), then the physics step for his velocity.
    const frameMs = 1000 / 60
    let now = 0, farthest = saulo.x
    const frame = () => {
        clock.advance(frameMs)
        now += frameMs
        saulo.update(now, frameMs)
        events.emit("update", now, frameMs)
        for (const enemy of enemies) if (enemy.active) enemy.selfUpdate(frameMs)
        const { x, y } = saulo.body.velocity
        saulo.setPosition(saulo.x + (x * frameMs) / 1000, saulo.y + (y * frameMs) / 1000)
        farthest = Math.max(farthest, saulo.x)
    }
    for (let t = 0; t < SAULO_GAS_CLOUD_DURATION_MS + SAULO_GAS_DOT_TICK_RATE_MS * 2; t += frameMs) frame()
    // He went out the other side of the group, under the companion's control.
    expect(farthest).toBeGreaterThan(enemies[1].x)
    expect(saulo.control).toBe(ai)
    enemies.forEach((enemy, i) => {
        const gas = poison[i].mock.calls.filter((call) => call[1] === saulo && call[2] === "poison" && call[5] === "Poison Gas")
        expect(gas.length).toBeGreaterThan(0)
        expect(enemy.health).toBeLessThan(before[i])
    })
})
