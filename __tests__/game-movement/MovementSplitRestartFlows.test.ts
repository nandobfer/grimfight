/**
 * Proximity index through the production entry points of two lifecycle changes:
 * - a Slime splitting with `Slime.castAbility` (the real `new Slime`, team add, stats and
 *   teleport of the clone);
 * - the next round starting with `Game.startRound` (team resets clear the previous fight's
 *   minions and the state change clears the index).
 * The index is warmed before each operation and queried in the same frame after it.
 */
import { EventEmitter } from "node:events"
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
        grid: withChains({ worldToCell: () => undefined }),
        inventory: [],
    }
    const scene = withChains(own)
    currentScene = scene

    const makeGroup = (withMinions: boolean): CreatureGroup => {
        const group = Object.create(CreatureGroup.prototype) as CreatureGroup
        Object.assign(group, { scene, children: { entries: [] }, augments: new Set(), auras: new Set() })
        if (withMinions) (group as unknown as Loose).minions = makeGroup(false)
        return group
    }
    const player = makeGroup(true)
    const enemy = makeGroup(true)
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
        const { Game } = await import("../../src/game/scenes/Game")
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

        game.startRound()

        expect(enemy.minions.getChildren()).toHaveLength(0)
        expect(player.minions.getChildren()).toHaveLength(0)
        expect(near(700, 400)).toEqual([])
        expect(proximity.stats.rebuilds).toBe(rebuilds + 1)
        expect(game.state).toBe("fighting")
    })

    it("with only summons left on the field, the round start alone re-indexes (no unit reset to rely on)", async () => {
        const { Game } = await import("../../src/game/scenes/Game")
        const { scene, enemy, near } = createWorld()
        const game = Object.setPrototypeOf(scene, Game.prototype) as InstanceType<typeof Game>
        Object.assign(game as unknown as Loose, { startBattleTimer: () => undefined, cancelItemDrags: () => undefined })

        const oldSummon = new Slime(currentScene as never)
        enemy.minions.add(oldSummon)
        oldSummon.teleportTo(700, 400)
        expect(near(700, 400)).toEqual([oldSummon])

        game.startRound()

        expect(near(700, 400)).toEqual([])
    })
})
