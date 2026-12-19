/**
 * Proximity index through the production entry points of two lifecycle changes:
 * - a Slime splitting with `Slime.castAbility` (the real `new Slime`, team add, stats and
 *   teleport of the clone);
 * - the next round starting with `Game.startRound` (team resets clear the previous fight's
 *   minions and the state change clears the index).
 * The index is warmed before each operation and queried in the same frame after it.
 */
import { EventEmitter } from "node:events"
import { fxTextures } from "../support/fxTextures"
import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => (await import("../game-items/phaserDeepMock")).createDeepPhaserMock())
// health and mana bars are UI outside this flow
vi.mock("../../src/game/ui/ProgressBar", () => ({
    ProgressBar: class {
        constructor() {
            return new Proxy({}, { get: (target, prop) => (prop in target ? Reflect.get(target, prop) : () => undefined) })
        }
    },
}))
await vi.hoisted(async () => {
    const { createDeepPhaserMock } = await import("../game-items/phaserDeepMock")
    ;(globalThis as Record<string, unknown>).Phaser = createDeepPhaserMock().default
})

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Creature } = await import("../../src/game/creature/Creature")
const { CreatureGroup } = await import("../../src/game/creature/CreatureGroup")
const { Slime } = await import("../../src/game/creature/monsters/Slime")
const { CombatProximity } = await import("../../src/game/systems/Movement/CombatProximity")
const { CombatClock } = await import("../../src/game/systems/CombatClock")
const { EnemyTeam } = await import("../../src/game/creature/monsters/EnemyTeam")
const { Game } = await import("../../src/game/scenes/Game")
const { PhysicsProgress, WORLD_STEP_EVENT } = await import("../../src/game/systems/Movement/PhysicsProgress")
type Creature = InstanceType<typeof Creature>
type CreatureGroup = InstanceType<typeof CreatureGroup>

type Loose = Record<PropertyKey, unknown>

/** Inert stand-in for any Phaser object: callable, constructible, every member is another one; numbers coerce to zero. */
function chain(): unknown {
    const target = function () {} as unknown as Loose
    return new Proxy(target, {
        get(t, prop) {
            if (prop === Symbol.toPrimitive) return () => 0
            if (typeof prop === "symbol" || prop === "then") return undefined
            if (prop in t) return Reflect.get(t, prop)
            const value = chain()
            Reflect.set(t, prop, value)
            return value
        },
        apply: () => chain(),
        construct: () => chain() as object,
    })
}

/** Animation manager the way Phaser keeps it: a definition per key, registered once and read back. */
function createAnimationManager() {
    const animations = new Map<string, Loose>()
    return {
        exists: (key: string) => animations.has(key),
        get: (key: string) => animations.get(key),
        create: (config: { key: string; frames: Array<{ key?: string; frame?: string | number }>; frameRate: number; repeat: number; yoyo?: boolean }) => {
            const animation = {
                frames: config.frames.map((frame) => ({ textureKey: frame.key, textureFrame: frame.frame ?? 0 })),
                frameRate: config.frameRate,
                repeat: config.repeat,
                yoyo: config.yoyo ?? false,
            }
            animations.set(config.key, animation)
            return animation
        },
    }
}

/** An object whose missing members are chains (scene systems, sprite plumbing). */
function withChains<T extends object>(own: T): T {
    return new Proxy(own, {
        get(target, prop, receiver) {
            if (prop in target || typeof prop === "symbol" || prop === "then") return Reflect.get(target, prop, receiver)
            const value = chain()
            Reflect.set(target, prop, value)
            return value
        },
    })
}

// ---- Phaser base classes used by the real code -------------------------------------

let currentScene: Loose = {}
const BODY = Symbol("body")
const EMITTER = Symbol("emitter")

// Sprite base of Creature: position, body and events are real; every other member is a chain.
const SpriteBase = Object.getPrototypeOf(Creature.prototype) as Loose
Object.setPrototypeOf(
    SpriteBase,
    new Proxy(
        {},
        {
            get(_target, prop) {
                if (typeof prop === "symbol" || prop === "then") return undefined
                return chain()
            },
        }
    )
)
Object.assign(SpriteBase, {
    x: -1000,
    y: -1000,
    active: true,
    depth: 0,
    setPosition(this: Loose, x: number, y: number) {
        this.x = x
        this.y = y
        return this
    },
    setVelocity(this: { body: { velocity: { x: number; y: number } } }, vx: number, vy: number) {
        this.body.velocity.x = vx
        this.body.velocity.y = vy
        return this
    },
    setActive(this: Loose, value: boolean) {
        this.active = value
        return this
    },
})
for (const method of ["on", "once", "off", "emit", "removeAllListeners", "listenerCount"] as const) {
    SpriteBase[method] = function (this: Loose, ...args: unknown[]) {
        const emitter = ((this[EMITTER] as EventEmitter | undefined) ??= new EventEmitter())
        return (emitter[method] as (...a: unknown[]) => unknown).apply(emitter, args)
    }
}
Object.defineProperty(SpriteBase, "scene", {
    get: () => currentScene,
    set() {},
    configurable: true,
})
Object.defineProperty(SpriteBase, "body", {
    get(this: Loose) {
        return ((this[BODY] as Loose | undefined) ??= withChains({
            enable: true,
            width: 40,
            height: 40,
            velocity: { x: 0, y: 0 },
            reset: (x: number, y: number) => {
                this.x = x
                this.y = y
            },
            stop: () => undefined,
        }))
    },
    set() {},
    configurable: true,
})

// Group base of CreatureGroup: an array of children.
const GroupBase = Object.getPrototypeOf(CreatureGroup.prototype) as Loose
Object.assign(GroupBase, {
    add(this: { children: { entries: unknown[] } }, child: unknown) {
        this.children.entries.push(child)
        return this
    },
    remove(this: { children: { entries: unknown[] } }, child: unknown) {
        const index = this.children.entries.indexOf(child)
        if (index >= 0) this.children.entries.splice(index, 1)
        return this
    },
    clear(this: { children: { entries: unknown[] } }) {
        this.children.entries.length = 0
        return this
    },
    getChildren(this: { children: { entries: unknown[] } }) {
        return this.children.entries
    },
    contains(this: { children: { entries: unknown[] } }, child: unknown) {
        return this.children.entries.includes(child)
    },
    emit() {
        return true
    },
})

function createWorld() {
    const world = { frame: 1 }
    const own: Loose = {
        state: "fighting",
        movementStrategy: "indexed",
        legacyMovementCounters: { pairs: 0, allocations: 0 },
        combatClock: new CombatClock(),
        game: withChains({ loop: { get frame() { return world.frame } } }),
        // board cells along the top of the arena, away from the points the tests query
        grid: withChains({ geometry:()=>({cols:15,allowedRowStart:2}),worldToCell: () => undefined, cols: 15, cellToCenter: (col: number, row: number) => ({ x: 32 + col * 64, y: 32 + Math.max(0, row) * 16 }) }),
        inventory: [],
        anims: createAnimationManager(),
        textures: fxTextures,
        add: withChains({ sprite: () => withChains({ scene, scaleX: 1 }) }),
    }
    const scene = withChains(own)
    currentScene = scene

    const makeGroup = (withMinions: boolean, prototype: object = CreatureGroup.prototype): CreatureGroup => {
        const group = Object.create(prototype) as CreatureGroup
        Object.assign(group, { scene, children: { entries: [] }, augments: new Set(), auras: new Set() })
        if (withMinions) (group as unknown as Loose).minions = makeGroup(false)
        return group
    }
    const player = makeGroup(true)
    // the real enemy team: its reset removes the split clones of the previous fight
    const enemy = makeGroup(true, EnemyTeam.prototype)
    ;(player as unknown as Loose).damageChart = { reset: () => undefined }
    ;(player as unknown as Loose).cancelDrags = () => undefined
    ;(player as unknown as Loose).discardCharacter = () => undefined
    const groups = () => [player, player.minions, enemy, enemy.minions]

    const proximity = new CombatProximity<Creature>({
        currentFrame: () => world.frame,
        forEachCombatant: (visit) => {
            for (const group of groups()) for (const creature of group.getChildren()) visit(creature)
        },
    })
    Object.assign(own, { combatProximity: proximity, playerTeam: player, enemyTeam: enemy })

    const near = (x: number, y: number, radius = 30) =>
        proximity
            .queryCircle(x, y, radius, [])
            .map((creature) => creature)
    return { world, scene, player, enemy, proximity, near }
}

describe("Slime split through Slime.castAbility", () => {
    it("the clone made by the real split is indexed where it lands, in the same frame", () => {
        const { enemy, near } = createWorld()
        const slime = new Slime(currentScene as never)
        enemy.add(slime)
        slime.reset()
        slime.teleportTo(300, 300)
        // big enough to split; the clone lands at a fixed point away from the parent
        slime.baseScale = 4
        slime.health = slime.maxHealth
        const landing = { x: 520, y: 300 }
        ;(slime as unknown as Loose).randomPointAround = () => landing

        expect(near(300, 300)).toEqual([slime]) // warm the index

        slime.castAbility()

        const clones = enemy.getChildren().filter((creature) => creature !== slime)
        expect(clones).toHaveLength(1)
        const clone = clones[0]
        expect(clone).toBeInstanceOf(Slime)
        expect({ x: clone.x, y: clone.y }).toEqual(landing)
        expect(near(landing.x, landing.y)).toEqual([clone])
        expect(near(300, 300)).toEqual([slime])
    })
})

describe("next round through Game.startRound", () => {
    it("drops the previous fight's summons and every stale neighbor in the same frame", async () => {
        const { scene, enemy, player, near, proximity } = createWorld()
        const game = Object.setPrototypeOf(scene, Game.prototype) as InstanceType<typeof Game>
        // round bookkeeping outside the movement flow
        Object.assign(game as unknown as Loose, { startBattleTimer: () => undefined, cancelItemDrags: () => undefined })

        const keeper = new Slime(currentScene as never)
        enemy.add(keeper)
        keeper.reset()
        keeper.teleportTo(100, 100)
        const oldSummon = new Slime(currentScene as never)
        enemy.minions.add(oldSummon)
        oldSummon.teleportTo(700, 400)

        expect(near(700, 400)).toEqual([oldSummon]) // warm the index with the previous fight
        const rebuilds = proximity.stats.rebuilds

        // the last fight ended: the next round starts from preparation
        game.state = "idle"
        game.startRound()

        expect(enemy.minions.getChildren()).toHaveLength(0)
        expect(player.minions.getChildren()).toHaveLength(0)
        expect(near(700, 400)).toEqual([])
        expect(proximity.stats.rebuilds).toBe(rebuilds + 1)
        expect(game.state).toBe("fighting")
    })

    it("with only summons left on the field, the round start alone re-indexes (no unit reset to rely on)", async () => {
        const { scene, enemy, near } = createWorld()
        const game = Object.setPrototypeOf(scene, Game.prototype) as InstanceType<typeof Game>
        Object.assign(game as unknown as Loose, { startBattleTimer: () => undefined, cancelItemDrags: () => undefined })

        const oldSummon = new Slime(currentScene as never)
        enemy.minions.add(oldSummon)
        oldSummon.teleportTo(700, 400)
        expect(near(700, 400)).toEqual([oldSummon])

        // the last fight ended: the next round starts from preparation
        game.state = "idle"
        game.startRound()

        expect(near(700, 400)).toEqual([])
    })

    it("a clone left by a real split in the last fight is removed from the team and from the neighbor queries", () => {
        const { scene, enemy, near } = createWorld()
        const game = Object.setPrototypeOf(scene, Game.prototype) as InstanceType<typeof Game>
        Object.assign(game as unknown as Loose, { startBattleTimer: () => undefined, cancelItemDrags: () => undefined })

        const slime = new Slime(currentScene as never)
        enemy.add(slime)
        slime.reset()
        slime.teleportTo(300, 300)
        slime.baseScale = 4
        slime.health = slime.maxHealth
        const landing = { x: 700, y: 420 }
        ;(slime as unknown as Loose).randomPointAround = () => landing
        slime.castAbility()

        const clone = enemy.getChildren().find((creature) => creature !== slime)!
        expect(clone.active).toBe(true)
        expect(near(landing.x, landing.y)).toEqual([clone]) // warm the index with the last fight

        // the last fight ended: the next round starts from preparation
        game.state = "idle"
        game.startRound()

        expect(enemy.getChildren()).toEqual([slime])
        expect(near(landing.x, landing.y)).toEqual([])
        expect(near(slime.x, slime.y, 1)).toEqual([slime])
    })
})

describe("physics progress installed by the scene", () => {
    // installation by Game.create itself: MovementSceneCreate.test.ts
    it("world steps feed the held-in-place check: frames without a step and steps with progress keep the decision, a step without progress re-decides", () => {
        const { scene, world, enemy, player } = createWorld()
        const game = Object.setPrototypeOf(scene, Game.prototype) as InstanceType<typeof Game>
        const physicsWorld = new EventEmitter()
        const sceneEvents = new EventEmitter()
        Object.assign(game as unknown as Loose, {
            physicsProgress: new PhysicsProgress(),
            physics: withChains({ world: physicsWorld }),
            sys: withChains({ events: sceneEvents }),
        })
        ;(game as unknown as { installPhysicsProgress(): void }).installPhysicsProgress()
        const WORLD_STEP = WORLD_STEP_EVENT
        expect(physicsWorld.listenerCount(WORLD_STEP)).toBe(1)

        const walker = new Slime(currentScene as never)
        enemy.add(walker)
        walker.reset()
        walker.teleportTo(100, 300)
        const goal = new Slime(currentScene as never)
        player.add(goal)
        goal.reset()
        goal.teleportTo(900, 300)
        walker.target = goal
        // ids come from Phaser's RNG, inert in this double
        Object.assign(walker as unknown as Loose, { speed: 60, id: "walker" })

        // the combat clock stays still: no scheduled decision, only the triggers
        const stepSeconds = 1 / 60
        const frame = (physicsStep: boolean, moves: boolean) => {
            world.frame += 1
            if (physicsStep) {
                if (moves) {
                    walker.x += walker.body.velocity.x * stepSeconds
                    walker.y += walker.body.velocity.y * stepSeconds
                }
                physicsWorld.emit(WORLD_STEP, stepSeconds)
            }
            walker.avoidOtherCharacters()
        }

        frame(true, true) // first decision
        const settled = walker.avoidance.decisions
        for (let index = 0; index < 12; index++) frame(index % 3 === 0, true)
        expect(walker.avoidance.decisions).toBe(settled)

        frame(true, false) // a step ran, the unit did not move
        expect(walker.avoidance.decisions).toBe(settled + 1)

        // the scene removes the listener when it goes away
        sceneEvents.emit(Phaser.Scenes.Events.SHUTDOWN as unknown as string)
        expect(physicsWorld.listenerCount(WORLD_STEP)).toBe(0)
    })
})
