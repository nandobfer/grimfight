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
                get: (obj, key) => (key in obj ? Reflect.get(obj, key) : Reflect.get(runtime, key)),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Fandral } from "../../src/game/creature/classes/Fandral"
import type { Direction } from "../../src/game/creature/Creature"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

interface Counter {
    duration: number
    ease: string
    onUpdate(tween: { getValue(): number }): void
    onComplete(): void
    onStop(): void
}

export function slashArena(direction: Direction = "up", cell = 2, jump = false) {
    const { scene, addPlayer, addEnemy, tweens, overlaps } = createCombatArena()
    const hero = addPlayer(CharacterRegistry.create("fandral", scene, "f") as Fandral)
    const enemy = () => {
        const u = addEnemy(MonsterRegistry.create("skeleton", scene), cell * 60, cell * 40)
        Object.assign(u.body!, { x: u.x - 4, y: u.y - 4, width: 8, height: 8 })
        u.health = u.maxHealth = 10000
        return u
    }
    const target = enemy()
    hero.target = target
    hero.facing = direction
    vi.spyOn(hero, "updateFacingDirection").mockImplementation(() => {})
    vi.spyOn(hero, "isInAttackRange").mockReturnValue(!jump)
    vi.spyOn(target, "randomPointAround").mockReturnValue({ x: 50, y: 60 })
    const events = new EventEmitter()
    const counters: Counter[] = [],
        sprites: Phaser.GameObjects.Sprite[] = []
    const stop = vi.fn()
    Object.assign(scene, {
        events,
        perRoundFx: {
            add: (s: Phaser.GameObjects.Sprite) => sprites.push(s),
            clear: () => sprites.filter((s) => s.active).forEach((s) => s.destroy()),
        },
    })
    Object.assign(scene.grid, {
        cols: 5,
        rows: 5,
        cellW: 60,
        cellH: 40,
        worldToCell: (x: number, y: number) => ({ col: x / 60, row: y / 40 }),
        cellToCenter: (col: number, row: number) => ({ x: col * 60, y: row * 40 }),
    })
    Object.assign(scene.tweens, {
        addCounter: (c: Counter) => {
            counters.push(c)
            return { stop }
        },
    })
    const advance = (progress: number) => counters[0].onUpdate({ getValue: () => progress })
    const jumpCallback = (key: string) =>
        (tweens.find((t) => t.config.targets === hero && t.config.ease === "Expo.easeOut")!.config[key] as () => void)()
    return {
        hero,
        target,
        enemy,
        scene,
        counters,
        sprites,
        stop,
        events,
        advance,
        land: () => jumpCallback("onComplete"),
        stopJump: () => jumpCallback("onStop"),
        overlaps,
    }
}
