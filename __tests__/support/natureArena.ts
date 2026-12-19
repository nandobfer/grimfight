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
                get: (obj, key) => (key in obj ? Reflect.get(obj, key) : Reflect.get(runtime, key)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Helyna } from "../../src/game/creature/classes/Helyna"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

export function natureArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const hero = arena.addPlayer(CharacterRegistry.create("helyna", scene, "h") as Helyna)
    const enemy = () => arena.addEnemy(MonsterRegistry.create("skeleton", scene), 10, 10)
    const victim = enemy()
    hero.target = victim
    return { ...arena, hero, enemy, victim }
}
