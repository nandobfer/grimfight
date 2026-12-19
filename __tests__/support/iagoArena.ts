import { EventEmitter } from "node:events"
import { afterEach, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const stub = (await import("./phaserRuntimeStub")).createPhaserRuntimeStub()
    vi.stubGlobal("Phaser", stub)
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { default: runtime },
            {
                get: (obj, key) => (Reflect.has(obj, key) ? Reflect.get(obj, key) : Reflect.get(runtime, key)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { EventBus } from "../../src/game/tools/EventBus"
import { IAGO_WHIRLWIND_DIE_FACES as faces } from "../../src/game/creature/classes/IagoDice"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

export function iagoArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const hero = arena.addPlayer(CharacterRegistry.create("iago", scene, "iago"))
    const enemy = (x: number, y = 0) => {
        const u = arena.addEnemy(MonsterRegistry.create("skeleton", scene), x, y)
        u.health = u.maxHealth = 10000
        return u
    }
    const target = enemy(56)
    hero.target = target
    const events = new EventEmitter(),
        sprites: Phaser.GameObjects.Sprite[] = []
    const clock = new CombatClock()
    Object.assign(scene, {
        events,
        combatClock: clock,
        lights: null,
        perRoundFx: {
            add: (sprite: Phaser.GameObjects.Sprite) => sprites.push(sprite),
            clear: () => sprites.filter((s) => s.active).forEach((s) => s.destroy()),
        },
    })
    Object.assign(scene.grid, { worldToCell: (_x: number, y: number) => ({ row: Math.floor(y / 40) }) })
    const roll = vi.spyOn(Phaser.Math, "Between").mockImplementation((min, max) => (min === 1 && max === faces ? faces : min))
    const tick = (delta: number) => {
        clock.advance(delta)
        events.emit("update", clock.nowMs, delta)
    }
    return { ...arena, hero, target, enemy, events, sprites, clock, roll, tick }
}
