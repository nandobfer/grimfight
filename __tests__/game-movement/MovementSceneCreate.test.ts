/**
 * The physics progress used by the avoidance "held in place" trigger, installed the way
 * the game does it: `Game.create()` runs for real (subsystems unrelated to movement are
 * inert doubles) and the Arcade world's step event is emitted. Nothing calls the installer
 * directly, so moving it out of the scene start (e.g. behind a debug key) breaks this test.
 */
import { EventEmitter } from "node:events"
import { describe, expect, it, vi } from "vitest"

const inert = vi.hoisted(() => {
    /** Callable, constructible, every member is another one; numbers coerce to zero. */
    const chain = (): unknown => {
        const target = function () {} as unknown as Record<PropertyKey, unknown>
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
    /** A class whose instances are chains. */
    class Inert {
        constructor() {
            return chain() as Inert
        }
    }
    return { chain, Inert }
})

vi.mock("phaser", async () => (await import("../game-items/phaserDeepMock")).createDeepPhaserMock())
await vi.hoisted(async () => {
    const { createDeepPhaserMock } = await import("../game-items/phaserDeepMock")
    ;(globalThis as Record<string, unknown>).Phaser = createDeepPhaserMock().default
})

// subsystems Game.create builds that have nothing to do with movement
vi.mock("../../src/game/tools/Grid", () => ({ Grid: inert.Inert }))
vi.mock("../../src/game/fx/GoldExplosion", () => ({ GoldCoinFx: inert.Inert }))
vi.mock("../../src/game/creature/character/PlayerTeam", () => ({
    PlayerTeam: class {
        constructor() {
            return Object.assign(inert.chain() as object, { activeTraits: [] })
        }
    },
}))
vi.mock("../../src/game/creature/monsters/EnemyTeam", () => ({ EnemyTeam: inert.Inert }))
vi.mock("../../src/game/systems/Shopkeeper", () => ({ Shopkeeper: inert.Inert }))
vi.mock("../../src/game/systems/Tavern", () => ({ Tavern: inert.Inert }))
vi.mock("../../src/game/ui/BattleTimerHud", () => ({ BattleTimerHud: inert.Inert }))
vi.mock("../../src/game/ui/InventoryBag", () => ({ InventoryBag: inert.Inert }))
vi.mock("../../src/game/systems/Performance/PerformanceMonitor", () => ({ PerformanceMonitor: inert.Inert }))
vi.mock("../../src/game/systems/Performance/GameSoakPort", () => ({ GameSoakPort: inert.Inert }))
vi.mock("../../src/game/systems/Performance/GameCrowdPort", () => ({ GameCrowdPort: inert.Inert }))
vi.mock("../../src/game/systems/Performance/CrowdScenario", () => ({ CrowdScenario: inert.Inert }))
vi.mock("../../src/game/systems/Performance/SoakRunner", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    SoakRunner: inert.Inert,
}))
vi.mock("../../src/game/systems/Performance/GamePerformanceProbe", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createGamePerformanceHost: () => inert.chain(),
}))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Creature } = await import("../../src/game/creature/Creature")
const { AvoidanceController } = await import("../../src/game/creature/CreatureSteering")
const { Game } = await import("../../src/game/scenes/Game")
const { WORLD_STEP_EVENT } = await import("../../src/game/systems/Movement/PhysicsProgress")
type Creature = InstanceType<typeof Creature>
type Loose = Record<PropertyKey, unknown>

function makeCreature(scene: unknown, id: string, x: number, y: number): Creature {
    const creature = Object.create(Creature.prototype) as Creature
    Object.assign(creature, {
        id,
        name: id,
        x,
        y,
        active: true,
        canBeTargeted: true,
        scene,
        speed: 60,
        attackRange: 1,
        level: 1,
        moveLocked: false,
        frozen: false,
        facing: "right",
        body: { width: 40, height: 40, velocity: { x: 0, y: 0 } },
        avoidance: new AvoidanceController(),
        avoidanceNeighbors: [],
        statusEffects: new Set(),
        conditions: { clear() {} },
        setVelocity(vx: number, vy: number) {
            creature.body.velocity.x = vx
            creature.body.velocity.y = vy
            return creature
        },
        play: () => creature,
        getAnimationTextureName: () => id,
    })
    return creature
}

/** A real Game scene whose Phaser systems are doubles; `create()` runs unchanged. */
function startScene() {
    const loop = { frame: 1 }
    // the Arcade world: an emitter (fixed steps) that also takes the physics rate main applies
    const physicsWorld = Object.assign(new EventEmitter(), { fps: 60, setFPS() {} })
    const sceneEvents = new EventEmitter()
    const game = new Game()
    Object.assign(game as unknown as Loose, {
        sys: { events: sceneEvents },
        events: new EventEmitter(),
        physics: Object.assign(inert.chain() as object, { world: physicsWorld }),
        game: Object.assign(inert.chain() as object, { loop }),
        cameras: inert.chain(),
        time: inert.chain(),
        tweens: inert.chain(),
        anims: inert.chain(),
        children: inert.chain(),
        add: inert.chain(),
        input: inert.chain(),
        // board, save and UI wiring outside the movement flow
        installPhysicsTiming: () => undefined,
        createBackground: () => undefined,
        configurePhysics: () => undefined,
        createLight: () => undefined,
        loadProgress: () => undefined,
        loadPlayerCharacters: () => undefined,
        buildFloor: () => undefined,
        installUiDragBridge: () => undefined,
        installBenchHoverBridge: () => undefined,
        emitProgress: () => undefined,
    })
    game.create()
    return { game, loop, physicsWorld, sceneEvents }
}

describe("physics progress through Game.create", () => {
    it("world steps after the scene starts feed the held-in-place trigger of a walking unit", () => {
        const { game, loop, physicsWorld, sceneEvents } = startScene()
        const WORLD_STEP = WORLD_STEP_EVENT
        expect(physicsWorld.listenerCount(WORLD_STEP)).toBe(1)

        const walker = makeCreature(game, "walker", 100, 300)
        const goal = makeCreature(game, "goal", 900, 300)
        walker.target = goal
        Object.assign(game as unknown as Loose, {
            state: "fighting",
            playerTeam: { children: {}, getChildren: () => [walker] },
            enemyTeam: { children: {}, getChildren: () => [goal] },
        })

        // the combat clock does not advance: no scheduled decision, only the triggers
        const stepSeconds = 1 / 60
        const frame = (physicsStep: boolean, moves: boolean) => {
            loop.frame += 1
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
        // a faster display: frames without a physics step, and steps where the unit walks
        for (let index = 0; index < 12; index++) frame(index % 3 === 0, true)
        expect(walker.avoidance.decisions).toBe(settled)

        // a step ran but the unit did not move: held in place, decided right away
        frame(true, false)
        expect(walker.avoidance.decisions).toBe(settled + 1)

        // removed with the scene
        sceneEvents.emit(Phaser.Scenes.Events.SHUTDOWN as unknown as string)
        expect(physicsWorld.listenerCount(WORLD_STEP)).toBe(0)
        game.disposeSceneBindings()
    })
})
