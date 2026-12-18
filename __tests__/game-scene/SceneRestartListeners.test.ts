import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))
// Scene systems whose own lifecycle is covered elsewhere: inert doubles, so `Game.create` runs for real.
vi.mock("../../src/game/tools/Grid", () => ({ Grid: class {} }))
vi.mock("../../src/game/fx/GoldExplosion", () => ({ GoldCoinFx: class {} }))
vi.mock("../../src/game/creature/monsters/EnemyTeam", () => ({ EnemyTeam: class { reset() {} } }))
vi.mock("../../src/game/systems/Shopkeeper", () => ({ Shopkeeper: class { npcGlow = { applyGraphicsProfile() {} }; dispose() {} } }))
vi.mock("../../src/game/systems/Tavern", () => ({ Tavern: class { npcGlow = { applyGraphicsProfile() {} }; dispose() {} } }))
vi.mock("../../src/game/ui/BattleTimerHud", () => ({ BattleTimerHud: class { update() {} destroy() {} } }))
vi.mock("../../src/game/ui/InventoryBag", () => ({ InventoryBag: class { dispose() {} close() {} } }))
vi.mock("../../src/game/systems/Performance/PerformanceMonitor", () => ({ PerformanceMonitor: class { dispose() {} } }))
vi.mock("../../src/game/systems/Performance/GamePerformanceProbe", () => ({ createGamePerformanceHost: () => ({}) }))
vi.mock("../../src/game/systems/Performance/GameSoakPort", () => ({ GameSoakPort: class {} }))
vi.mock("../../src/game/systems/Performance/SoakRunner", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    SoakRunner: class { dispose() {} },
}))
vi.mock("../../src/game/creature/character/PlayerTeam", async (importOriginal) => {
    const { FakeEmitter: Emitter } = await import("../support/fakePhaser")
    return {
        ...(await importOriginal<object>()),
        PlayerTeam: class extends Emitter {
            damageChart = { dispose() {}, reset() {} }
            augments = new Set()
            auras = new Set()
            activeTraits = []
            getChildren() {
                return []
            }
        },
    }
})

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Game } = await import("../../src/game/scenes/Game")
const { Creature } = await import("../../src/game/creature/Creature")
const { Crownguard } = await import("../../src/game/systems/Items/completed/Crownguard")
const { ResourceScopes } = await import("../../src/game/tools/ResourceScopes")
const { Lifetime } = await import("../../src/game/tools/Lifetime")
const { ItemInventory } = await import("../../src/game/systems/Items/ItemInventory")
const { RefreshRateEstimator } = await import("../../src/game/systems/Performance/RefreshRateEstimator")
const { CombatClock } = await import("../../src/game/systems/CombatClock")

vi.spyOn(console, "log").mockImplementation(() => {})

type GameInstance = InstanceType<typeof Game>

function counts(emitter: FakeEmitter) {
    return Object.fromEntries(emitter.eventNames().map((event) => [event, emitter.listenerCount(event)]))
}

const eventBusCounts = () => counts(EventBus as unknown as FakeEmitter)

/**
 * Systems of one scene, the way Phaser keeps them: `sys.events` and `events` are the same emitter and
 * survive a restart of the same scene instance; the display list is destroyed on shutdown.
 */
function createSceneSystems() {
    const scene = new FakeScene()
    // the Arcade world is an emitter too: the scene listens to its fixed steps
    const world = Object.assign(new FakeEmitter(), { update() {}, postUpdate() {}, fps: 60, setFPS() {} })
    scene.events.on("update", world.update, world)
    scene.events.on("postupdate", world.postUpdate, world)
    return {
        scene,
        world,
        keyboard: new FakeEmitter(),
        // The game-level emitter outlives scenes: listeners the scene puts there must leave with it.
        gameEvents: new FakeEmitter(),
        displayList: [] as Array<{ destroy(fromScene?: boolean): void }>,
    }
}

type SceneSystems = ReturnType<typeof createSceneSystems>

/**
 * A real Game instance on fake scene systems. Only scene construction unrelated to listeners (art,
 * lights, physics configuration, save loading, floor building) is replaced; `create` and
 * `disposeSceneBindings` run as written.
 */
function createGame(systems: SceneSystems) {
    const game = Object.create(Game.prototype) as GameInstance & { progressEmits: number; anvilChecks: number }
    Object.assign(game, {
        sys: { events: systems.scene.events },
        events: systems.scene.events,
        physics: { world: systems.world, disableUpdate: () => {} },
        cameras: { main: {} },
        add: { group: () => new FakeGroup() },
        input: { keyboard: systems.keyboard },
        game: { resume: () => {}, events: systems.gameEvents, loop: { rawDelta: 16 } },
        tweens: systems.scene.tweens,
        refreshRateEstimator: new RefreshRateEstimator(),
        combatClock: new CombatClock(),
        anims: { globalTimeScale: 1 },
        children: { list: [] },
        time: systems.scene.time,
        inventory: new ItemInventory(),
        dragFromBoard: new Map(),
        claimedItemChoiceFloors: new Set(),
        progressEmits: 0,
        anvilChecks: 0,
        createBackground: () => {},
        configurePhysics: () => {},
        createLight: () => {},
        createArenaTorches: () => {},
        // the saved run itself (RunPersistence, RunProgression) is covered in game-run/ and RunFlowScene
        loadRun: () => {},
        buildFloor: () => {},
        emitProgress(this: { progressEmits: number }) {
            this.progressEmits += 1
        },
        handleArtifactsFloor(this: { anvilChecks: number }) {
            this.anvilChecks += 1
        },
    })
    return game
}

/** A unit of the scene with a modifier listening to the scene's round events. */
function addEquippedUnit(game: GameInstance, systems: SceneSystems) {
    const unit = Object.create(Creature.prototype) as InstanceType<typeof Creature> & FakeEmitter & { shields: number[] }
    const shields: number[] = []
    Object.assign(unit, {
        scene: game,
        active: true,
        items: new Set(),
        auras: new Set(),
        resourceScopes: new ResourceScopes(),
        pendingAttackBonuses: new Map(),
        inputListeners: new Lifetime(),
        baseAbilityPower: 10,
        armor: 0,
        shields,
        gainShield: (value: number) => shields.push(value),
    })
    unit.attributes.power.reset(unit.baseAbilityPower)
    const crown = Object.create(Crownguard.prototype) as InstanceType<typeof Crownguard>
    Object.assign(crown, { id: `crown-${systems.displayList.length}`, scene: game, name: "Crown Guard" })
    unit.items.add(crown)
    crown.applyModifier(unit)
    systems.displayList.push(unit)
    return unit
}

/** Direct scene destruction: the DESTROY event as the first end-of-scene signal, then the display list goes. */
function destroyDirectly(systems: SceneSystems) {
    systems.scene.events.emit("destroy")
    for (const object of systems.displayList.splice(0)) object.destroy(true)
}

/** Phaser's shutdown: the SHUTDOWN event, then every object of the display list is destroyed. */
function shutdown(systems: SceneSystems) {
    systems.scene.events.emit("shutdown")
    for (const object of systems.displayList.splice(0)) object.destroy(true)
}

describe("scene shutdown and recreation", () => {
    it("restarting the same scene keeps every subscription at the level of the first creation", () => {
        const before = eventBusCounts()
        const systems = createSceneSystems()
        const game = createGame(systems)

        game.create()
        const unit = addEquippedUnit(game, systems)
        const persistence = game.runPersistence
        const firstEventBus = eventBusCounts()
        const firstScene = counts(systems.scene.events)
        const firstKeyboard = counts(systems.keyboard)
        const firstGameEvents = counts(systems.gameEvents)
        const firstWorld = counts(systems.world)
        expect(firstWorld).not.toEqual({})

        for (let restart = 0; restart < 10; restart++) {
            shutdown(systems)
            expect(eventBusCounts()).toEqual(before)
            expect(counts(systems.keyboard)).toEqual({})
            expect(counts(systems.gameEvents)).toEqual({})
            expect(counts(systems.world)).toEqual({})

            game.create()
            addEquippedUnit(game, systems)
        }

        expect(eventBusCounts()).toEqual(firstEventBus)
        expect(counts(systems.scene.events)).toEqual(firstScene)
        expect(counts(systems.keyboard)).toEqual(firstKeyboard)
        expect(counts(systems.gameEvents)).toEqual(firstGameEvents)
        expect(counts(systems.world)).toEqual(firstWorld)
        // The run controllers subscribe to nothing: the same writer is reused, never left hydrating or batching.
        expect(game.runPersistence).toBe(persistence)
        expect(game.runPersistence.isHydrating).toBe(false)
        expect(game.runPersistence.isBatching).toBe(false)
        expect(game.state).toBe("idle")

        // Bindings answer once, and the units of previous runs no longer react to the scene's rounds.
        game.progressEmits = 0
        EventBus.emit("get-progress")
        expect(game.progressEmits).toBe(1)

        systems.scene.events.emit("gamestate", "fighting")
        expect(unit.shields).toEqual([])

        shutdown(systems)
        expect(eventBusCounts()).toEqual(before)
    })

    it("after the scene is destroyed directly (no shutdown first) and replaced, only the new scene answers the EventBus", () => {
        const before = eventBusCounts()
        const oldSystems = createSceneSystems()
        const oldGame = createGame(oldSystems)
        oldGame.create()
        const oldUnit = addEquippedUnit(oldGame, oldSystems)

        // Tearing the whole game down (PhaserGame unmount) can destroy the active scene directly.
        destroyDirectly(oldSystems)
        expect(eventBusCounts()).toEqual(before)
        expect(oldSystems.scene.events.listenerCount("shutdown")).toBe(0)

        const newSystems = createSceneSystems()
        const newGame = createGame(newSystems)
        newGame.create()
        const newUnit = addEquippedUnit(newGame, newSystems)
        EventBus.emit("ui-anvil")
        expect(oldGame.anvilChecks).toBe(0)
        expect(newGame.anvilChecks).toBe(1)
        // Only the physics plugin's own update listener is left on the old scene (Phaser tears that
        // plugin down with the scene): no Game, timing or modifier subscription survives.
        expect(counts(oldSystems.scene.events)).toEqual({ update: 1 })
        expect(oldSystems.scene.events.listeners("update")).toEqual([oldSystems.world.update])
        expect(counts(oldSystems.world)).toEqual({})

        oldSystems.scene.events.emit("gamestate", "fighting")
        newSystems.scene.events.emit("gamestate", "fighting")
        expect(oldUnit.shields).toEqual([])
        expect(newUnit.shields).toHaveLength(1)

        shutdown(newSystems)
        expect(eventBusCounts()).toEqual(before)
    })
})
