import { createRequire } from "node:module"
import { vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("./phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)
import { EventEmitter } from "node:events"
import { createCombatArena } from "./combatArena"
import { Rokmora } from "../../src/game/creature/classes/Rokmora"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { ROKMORA_ARCHER_STAR_DELAY_MS } from "../../src/game/creature/classes/RokmoraConstellations"
import { CombatClock } from "../../src/game/systems/CombatClock"

// Use Phaser's worker path to load engine modules without DOM device probes.
export function rockEngine() {
    const load = createRequire(import.meta.url)
    vi.stubGlobal("importScripts", () => {})
    try {
        return {
            World: load("phaser/src/physics/arcade/World") as typeof Phaser.Physics.Arcade.World,
            Factory: load("phaser/src/physics/arcade/Factory") as typeof Phaser.Physics.Arcade.Factory,
            Zone: load("phaser/src/gameobjects/zone/Zone") as typeof Phaser.GameObjects.Zone,
            Game: load("phaser/src/core/Game") as typeof Phaser.Game,
            Events: load("phaser/src/events/EventEmitter") as typeof Phaser.Events.EventEmitter,
            TweenManager: load("phaser/src/tweens/TweenManager") as typeof Phaser.Tweens.TweenManager,
        }
    } finally {
        vi.unstubAllGlobals()
    }
}

export function timedRockArena() {
    const arena = rockArena()
    const { scene, frame } = arena
    const { Game, Events, TweenManager } = rockEngine()
    const events = new Events()
    const game: Phaser.Game = Object.assign(Object.create(Game.prototype), {
        events: new Events(),
        scene: {
            update(time: number, delta: number) {
                events.emit("update", time, delta)
                frame(scene.combatClock.advance(delta))
            },
        },
    })
    Object.assign(scene, { game, events, sys: { events }, children: { list: [] }, combatClock: new CombatClock() })
    scene.tweens = new TweenManager(scene)
    events.emit("start")
    scene["installTweenClockResync"]()
    return {
        ...arena,
        events,
        advance(steps: number) {
            for (let i = 0; i < steps; i++) {
                vi.advanceTimersByTime(20)
                game.headlessStep(Date.now(), 20)
            }
        },
    }
}

export function rockArena() {
    const arena = createCombatArena()
    const { scene } = arena
    const events = new EventEmitter()
    Object.assign(scene, { events, combatClock: undefined })
    const parts: Phaser.GameObjects.Sprite[] = []
    const zones: Phaser.Physics.Arcade.Sprite[] = []
    const line = vi.fn()
    Object.assign(scene.add, {
        sprite(x: number, y: number, key: string) {
            const part = new Phaser.GameObjects.Sprite(scene, x, y, key)
            Object.assign(part, { texture: { key }, setFrame: vi.fn() })
            parts.push(part)
            return part
        },
        zone(x: number, y: number, w: number, h: number) {
            const zone = new Phaser.Physics.Arcade.Sprite(scene, x, y, "zone")
            Object.assign(zone, { width: w, height: h })
            Object.assign(zone.body!, { setCircle: vi.fn() })
            zones.push(zone)
            return zone
        },
    })
    const target = arena.addEnemy(new Skeleton(scene, "skeleton"), 200, 0)
    target.health = target.maxHealth = 10000
    const rock = arena.addPlayer(new Rokmora(scene, "rock"), 0, 0)
    const links = Reflect.get(Reflect.get(rock, "constellationGraphic"), "links")
    Object.assign(links, {
        lineBetween: line,
        clear: () => {
            line.mockClear()
            return links
        },
    })
    rock.target = target
    rock.withTargetUpdate = target.update = () => {}
    const partsOf = (suffix: string) => parts.filter((p) => p.texture.key === `fx-rokmora-${suffix}` && p.active && p.visible)
    function shoot() {
        rock.landAttack()
        arena.frame(ROKMORA_ARCHER_STAR_DELAY_MS)
        return arena.overlaps.find((o) => Object.is(o.group, target))!
    }
    return { ...arena, rock, target, partsOf, events, zones, line, shoot }
}
