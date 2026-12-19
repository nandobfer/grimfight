import { vi } from "vitest"
vi.mock("phaser", async () => {
    const runtime = (await import("./phaserRuntimeStub")).createPhaserRuntimeStub()
    vi.stubGlobal("Phaser", runtime)
    return new Proxy({ __esModule: true, default: runtime }, { has: () => true, get: (o, k) => (k in o ? Reflect.get(o, k) : runtime[k]) })
})
import { Game } from "../../src/game/scenes/Game"
import { Robilton } from "../../src/game/creature/classes/Robilton"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { createCombatArena } from "./combatArena"
void Game
export function arena() {
    const a = createCombatArena(),
        s = a.scene
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(s, {
        events: new Phaser.Events.EventEmitter(),
        children: { list: [] },
        projectiles: new Phaser.GameObjects.Group(s),
        perRoundFx: new Phaser.GameObjects.Group(s),
        combatClock: undefined,
    })
    const create = s.add.sprite
    const counters: Phaser.Types.Tweens.NumberTweenBuilderConfig[] = []
    const timers: { delay: number; callback: () => void; remove: ReturnType<typeof vi.fn> }[] = []
    Object.assign(s.add, {
        sprite: (...args: Parameters<typeof create>) => {
            const part = create(...args)
            part.texture.key = args[2] as string
            Object.assign(part, { frame: { name: args[3] } })
            sprites.push(part)
            return part
        },
        zone: (x: number, y: number, width: number, height: number) =>
            Object.assign(new Phaser.Events.EventEmitter(), {
                x,
                y,
                width,
                height,
                active: true,
                scene: s,
                body: { velocity: {}, setCircle: vi.fn() },
                destroy() {
                    this.active = false
                },
            }),
    })
    Object.assign(s.tweens, {
        addCounter: (config: (typeof counters)[number]) => {
            counters.push(config)
            return { stop: vi.fn() }
        },
    })
    Object.assign(s.time, {
        delayedCall: (delay: number, callback: () => void) => {
            const t = { delay, callback, remove: vi.fn() }
            timers.push(t)
            return t
        },
    })
    const r = a.addPlayer(new Robilton(s, "caster"), 100, 100)
    const enemy = (x: number) => {
        const u = a.addEnemy(MonsterRegistry.create("zombie", s), x, 100)
        u.health = u.maxHealth = 10000
        return u
    }
    const target = enemy(180)
    r.target = target
    return { ...a, s, r, enemy, target, sprites, counters, timers }
}
