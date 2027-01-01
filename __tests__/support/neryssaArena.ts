import { afterEach, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(stub.Math.RND, { frac: () => 0.12 })
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (obj, key) => (key === "default" ? runtime : key in obj ? Reflect.get(obj, key) : runtime[key]),
                has: () => true,
            },
        ),
)

import "../../src/game/scenes/Game"
import { EventEmitter } from "node:events"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Neryssa } from "../../src/game/creature/classes/Neryssa"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { createCombatArena } from "../support/combatArena"

const cleanup = new Set<EventEmitter>()
afterEach(() => {
    for (const events of cleanup) events.emit("shutdown")
    cleanup.clear()
    vi.restoreAllMocks()
})

export function setup() {
    const arena = createCombatArena(),
        { scene } = arena
    const events = new EventEmitter(),
        clock = new CombatClock()
    cleanup.add(events)
    Object.assign(scene, {
        events,
        combatClock: clock,
        perRoundFx: new Set(),
        tideArea: undefined,
        arenaBounds: { left: 0, top: 0, right: 700, bottom: 700 },
    })
    const unit = arena.addPlayer(CharacterRegistry.create("neryssa", scene, "caster") as Neryssa, 320, 410)
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 320, 160)
    unit.target = target
    target.health = target.maxHealth = 5000
    const refill = () => unit.regenMana(Math.ceil((1000 * unit.maxMana) / unit.manaPerSecond))
    const tick = (ms = 1250) => {
        clock.advance(ms)
        events.emit("postupdate")
    }
    return { arena, scene, unit, target, refill, tick, events }
}
