import { CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
/**
 * Round cycle, progression and local saves through the real Game scene methods (`loadRun`,
 * `startRound`, `update`, `endRoundSoon`, `onFloorDefeated`, `onPlayerDefeated`, `gameOver`,
 * `saveProgress`) and the real PlayerTeam / Bench / CharacterStore, with Phaser, the registries
 * and the units replaced by test doubles. Local storage is an in-memory map that records every
 * write, so each test can count writes per key and compare what a reload would see.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { deepNoop } from "../support/phaserRuntimeStub"
import { RNG } from "../../src/game/tools/RNG"
import type { Item } from "../../src/game/systems/Items/Item"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import type { StoreItem } from "../../src/game/creature/character/CharacterStore"
import { characterDisplayName } from "../../src/game/creature/CharacterDisplayName"
import { BoardGeometry, cellToCenter, playerCellOrder, worldToCell } from "../../src/game/creature/character/BoardPlacement"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/DamageChart", () => ({ DamageChart: class {} }))
vi.mock("../../src/game/systems/Traits/TraitsRegistry", () => ({ TraitsRegistry: { compTraits: () => [], entries: () => [] } }))
const encounter = vi.hoisted(() => ({ generateEncounter: vi.fn(() => ({ monsters: [], isBoss: false })) }))
vi.mock("../../src/game/tools/Encounter", () => encounter)

/** Characters and items that still exist; anything else stands for content removed from the game. */
const KNOWN_CHARACTERS = ["nala", "clover", "maximus", "jadis", "grok", "lizwan", "mordred"]
const KNOWN_ITEMS = ["sword", "bow", "rod", "vest", "belt", "tear", "deathblade", "radiantblade"]

const registry = vi.hoisted(() => ({
    load: vi.fn(),
    create: vi.fn(),
    random: vi.fn(),
    has: vi.fn(),
    randomDefinition: vi.fn(),
    getAllRegistered: vi.fn(),
    definition: vi.fn(),
}))
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: registry }))

const items = vi.hoisted(() => ({
    created: 0,
    has: (key: string) => key !== "removed-item",
    create: (key: string) => items.make(key),
    describe: (key: string) => ({ key, name: `name of ${key}` }),
    artifacts: () => ["radiantblade"],
    completed: () => ["deathblade"],
    randomComponent: (_scene: unknown, exclude: string[] = []) => items.make(KNOWN_ITEMS[exclude.length]),
    randomArtifact: (_scene: unknown, exclude: string[] = []) => items.make(exclude.length ? `artifact${exclude.length}` : "radiantblade"),
    randomCompleted: (_scene: unknown, exclude: string[] = []) => items.make(exclude.length ? `completed${exclude.length}` : "deathblade"),
    categoryOf: () => "component",
    isArtifact: () => false,
    make: (key: string) => {
        items.created += 1
        return { id: `item-${items.created}`, key, sprite: { destroy: () => undefined }, cancelDrag: () => undefined, store: () => undefined }
    },
}))
vi.mock("../../src/game/systems/Items/ItemRegistry", () => ({ ItemRegistry: items }))

type Unit = ReturnType<typeof makeUnit>
type FakeItem = ReturnType<typeof items.make>

/** Minimal Phaser Group: membership, active count and removal on destroy. */
class TestGroup {
    scene: unknown
    children: Unit[] = []
    constructor(scene: unknown) {
        this.scene = scene
    }
    add(child: Unit) {
        if (!this.children.includes(child)) this.children.push(child)
        child.groups.add(this)
        return this
    }
    remove(child: Unit) {
        this.children = this.children.filter((candidate) => candidate !== child)
        child.groups.delete(this)
        return this
    }
    contains(child: Unit) {
        return this.children.includes(child)
    }
    getChildren() {
        return this.children
    }
    countActive() {
        return this.children.filter((child) => child.active).length
    }
    getLength() {
        return this.children.length
    }
    clear() {
        for (const child of [...this.children]) child.groups.delete(this)
        this.children = []
        return this
    }
}

await import("../support/fakePhaser")
const phaserGlobal = (globalThis as unknown as { Phaser: { GameObjects: Record<string, unknown> } }).Phaser
phaserGlobal.GameObjects.Group = TestGroup
let uuids = 0
// ids of new offers and repaired units; offers keep their order
Object.assign(phaserGlobal, { Utils: { String: { UUID: () => `uuid-${++uuids}` }, Array: { Shuffle: <T>(list: T[]) => list } } })
// enemy augments of new floors pick the first registered one
Object.assign((phaserGlobal as unknown as { Math: { RND: object } }).Math.RND, {
    pick: <T>(list: T[]) => list[0], weightedPick: <T>(list: T[]) => list[0],
})

await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Game } = await import("../../src/game/scenes/Game")
const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
const { ItemInventory } = await import("../../src/game/systems/Items/ItemInventory")
const { BattleTimer, defaultBattleTimerOptions } = await import("../../src/game/systems/BattleTimer")
const { CombatClock } = await import("../../src/game/systems/CombatClock")
const { FakeClock } = await import("../support/fakePhaser")
const { AugmentsRegistry } = await import("../../src/game/systems/Augment/AugmentsRegistry")
const { AnvilAugment } = await import("../../src/game/systems/Augment/AnvilAugment")
const { ArtifactAndCompletedAnvilAugment } = await import("../../src/game/systems/Augment/ArtifactAndCompletedAnvilAugment")
const { calculateFloorVictoryReward, calculateFloorVictoryExtraLives, calculateDefeatConsolationGold } = await import("../../src/game/creature/character/floorReward")
const { isBossFloor } = await import("../../src/game/tools/BossFloor")
const { STARTING_PLAYER_GOLD, STARTING_PLAYER_LIVES } = await import("../../src/game/systems/Run/RunProgression")
const { RUN_JOURNAL_KEY } = await import("../../src/game/tools/RunStorage")
const { RunPersistence } = await import("../../src/game/systems/Run/RunPersistence")

type GameInstance = InstanceType<typeof Game>

const geometry: BoardGeometry = { left: 0, top: 0, cellW: 10, cellH: 10, cols: 5, rows: 6, allowedRowStart: 3 }
const cells = playerCellOrder(geometry)
const FRAME_MS = 1000 / 60

const fixtureDir = join(process.cwd(), "__tests__/fixtures/saves/v1.13.2")
const fixture = (name: "progress" | "characters" | "bench" | "store") => readFileSync(join(fixtureDir, `${name}.json`), "utf8")

/** Board unit double with the Character surface the team, bench, store and scene use. */
function makeUnit(scene: GameInstance, options: { id: string; name?: string; level?: number; cell?: number; items?: string[] }) {
    const position = options.cell === undefined ? { x: 0, y: 0 } : cellToCenter(geometry, cells[options.cell])
    const unit = {
        id: options.id,
        name: options.name ?? "nala",
        level: options.level ?? 1,
        boardX: position.x,
        boardY: position.y,
        x: position.x,
        y: position.y,
        active: true,
        merging: false,
        scale: 1,
        scene: scene as GameInstance | undefined,
        team: undefined as unknown,
        items: new Set<FakeItem>((options.items ?? []).map((key) => items.make(key))),
        groups: new Set<TestGroup>(),
        body: { reset: vi.fn(), enable: true },
        setPosition(x: number, y: number) {
            unit.x = x
            unit.y = y
            return unit
        },
        reset() {
            if (unit.boardX && unit.boardY) unit.setPosition(unit.boardX, unit.boardY)
        },
        loadFromDto(dto: CharacterDto) {
            unit.level = dto.level
            unit.boardX = dto.boardX
            unit.boardY = dto.boardY
            unit.items = new Set((dto.items ?? []).map((key) => items.make(key)))
        },
        levelUp() {
            unit.level += 1
            unit.scene?.invalidateCharacterCount()
        },
        getDto(): CharacterDto {
            const placed = unit.boardX > 0 && unit.boardY > 0
            return {
                id: unit.id,
                name: unit.name,
                level: unit.level,
                boardX: placed ? unit.boardX : 0,
                boardY: placed ? unit.boardY : 0,
                abilityDescription: "",
                baseCritDamageMultiplier: 1,
                items: Array.from(unit.items).map((item) => item.key),
            }
        },
        /** Mirrors Character.unequipItem: the item goes to the backpack and a team member persists. */
        unequipItem(item: FakeItem) {
            unit.items.delete(item)
            unit.scene?.availableItems.add(item as never, { animate: false })
            const team = unit.team as InstanceType<typeof PlayerTeam> | undefined
            if (!unit.scene?.isHydratingSavedRun && team?.contains(unit as never)) {
                team.saveCurrentCharacters()
                unit.scene?.saveProgress()
            }
        },
        refreshStats: vi.fn(),
        onPlacementChange: vi.fn(),
        cancelPendingDrag: vi.fn(),
        resetMouseEvents: vi.fn(),
        disableInteractive: vi.fn(),
        setInteractive: vi.fn(),
        glowTemporarily: vi.fn(),
        expireStatusEffects: vi.fn(),
        destroyUi: vi.fn(),
        discard() {
            unit.destroy()
        },
        destroy() {
            unit.groups.forEach((group) => group.remove(unit))
            unit.scene = undefined
        },
    }
    return unit
}

/** In-memory local storage that records every write. */
const localData = new Map<string, string>()
const writes: Array<[string, string]> = []
/** Keys whose `setItem` fails like a full storage (quota exceeded). */
const failingKeys = new Set<string>()

function writesOf(key: string, from = 0) {
    return writes.slice(from).filter(([written]) => written === key).length
}

/** Writes per run key; the commit journal is bookkeeping and is checked separately. */
function writesPerKey(from = 0) {
    const counts: Record<string, number> = {}
    for (const [key] of writes.slice(from)) {
        if (key === RUN_JOURNAL_KEY) continue
        counts[key] = (counts[key] ?? 0) + 1
    }
    return counts
}

/** What a reload reads, key by key (without the journal). */
function storedRun() {
    return Object.fromEntries([...localData].filter(([key]) => key !== RUN_JOURNAL_KEY))
}

function loadFixtureSave() {
    for (const name of ["progress", "characters", "bench", "store"] as const) localData.set(name, fixture(name))
}

/** Enemy side: the round outcome is driven by `wiped`. */
function makeEnemyTeam(game: GameInstance) {
    const enemies = {
        wiped: false,
        augments: new Set<InstanceType<typeof AugmentsRegistry> | { name: string; chosenFloor: number }>(),
        reset: vi.fn(),
        clear: vi.fn(),
        add: vi.fn(),
        isWiped: () => enemies.wiped,
        getChildren: () => [],
        emitAugments: vi.fn(),
        addAugment(augment: { chosenFloor: number }) {
            augment.chosenFloor = game.floor
            enemies.augments.add(augment as never)
            game.saveProgress()
        },
    }
    return enemies
}

/**
 * A scene built from the real Game prototype: only Phaser, the grid view, FX and the enemy side
 * are doubles. Reloading builds a second scene on the same storage, the way the page does.
 */
function createScene() {
    const tweenQueue: Array<{ onComplete?: () => void }> = []
    const game = Object.create(Game.prototype) as GameInstance
    const enemyTeam = makeEnemyTeam(game)
    Object.assign(game, {
        state: "idle",
        version: "v1.1.0",
        manualGameSpeed: 1,
        max_bench_size: Infinity,
        tweens: { timeScale: 1, add: vi.fn((config: { onComplete?: () => void }) => void tweenQueue.push(config)) },
        time: new FakeClock(),
        input: { setDraggable: vi.fn() },
        add: { existing: vi.fn() },
        events: { emit: vi.fn() },
        anims: { globalTimeScale: 1 },
        children: { list: [] },
        combatClock: new CombatClock(),
        inventory: new ItemInventory(),
        dragFromBoard: new Map(),
        battleTimer: new BattleTimer(defaultBattleTimerOptions),
        battleTimerHud: { update: vi.fn() },
        goldCoinFx: { explodeCameraCenterToCounter: vi.fn() },
        shopkeeper: { animate:vi.fn(), onCharacterDragGlow: vi.fn(), hideCharacterCost: vi.fn() },
        grid: {
            geometry: () => geometry,
            updateCharacterCount: vi.fn(),
            hideHighlight: vi.fn(),
            hideDropOverlay: vi.fn(),
            worldToCell: () => null,
        },
        enemyTeam,
    })
    const team = new PlayerTeam(game, true)
    Object.assign(team, { damageChart: { reset: vi.fn(), flush: vi.fn(), dispose: vi.fn() } })
    game.playerTeam = team

    const flushTweens = () => {
        while (tweenQueue.length > 0) tweenQueue.shift()!.onComplete?.()
    }
    /** Completes only the oldest queued tween (tweens it queues wait for the next call). */
    const runNextTween = () => tweenQueue.shift()?.onComplete?.()
    const pendingTweens = () => tweenQueue.length
    /** One scene frame: due timers, then Game.update with the raw frame time. */
    const frame = (ms = FRAME_MS) => {
        ;(game.time as InstanceType<typeof FakeClock>).advance(ms * game.time.timeScale)
        game.update(0, ms)
    }

    return { game, team, enemyTeam, flushTweens, runNextTween, pendingTweens, frame }
}

/** What the player sees of the run (board, bench, store, backpack, augments and progress). */
function runState(game: GameInstance) {
    return {
        board: game.playerTeam
            .getChildren()
            .map((unit) => ({ id: unit.id, name: unit.name, level: unit.level, boardX: unit.boardX, boardY: unit.boardY, items: unit.getDto().items }))
            .sort((a, b) => a.id.localeCompare(b.id)),
        bench: game.playerTeam.bench.characters,
        store: game.playerTeam.store.items,
        backpack: game.inventory.serialize(),
        playerAugments: Array.from(game.playerTeam.augments).map((augment) => [augment.name, augment.chosenFloor]),
        enemyAugments: Array.from(game.enemyTeam.augments).map((augment) => [augment.name, augment.chosenFloor]),
        progress: { floor: game.floor, gold: game.playerGold, lives: game.playerLives, claimed: Array.from(game.claimedItemChoiceFloors) },
    }
}

/** A fresh scene loading what is in storage, like reloading the page. */
function reload() {
    const scene = createScene()
    scene.game.loadRun()
    return scene
}

beforeEach(() => {
    localData.clear()
    writes.length = 0
    failingKeys.clear()
    items.created = 0
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => localData.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (failingKeys.has(key)) throw new DOMException("The quota has been exceeded.", "QuotaExceededError")
            writes.push([key, value])
            localData.set(key, value)
        },
        removeItem: (key: string) => void localData.delete(key),
    })
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.spyOn(console, "log").mockImplementation(() => undefined)
    vi.spyOn(console, "warn").mockImplementation(() => undefined)

    registry.has.mockImplementation((name: string) => KNOWN_CHARACTERS.includes(name))
    registry.create.mockImplementation((name: string, scene: GameInstance, id: string, boardX = 0, boardY = 0) => {
        if (!KNOWN_CHARACTERS.includes(name)) throw new Error(`Character class not found: ${name}`)
        const unit = makeUnit(scene, { id, name })
        unit.boardX = boardX
        unit.boardY = boardY
        return unit
    })
    registry.load.mockImplementation((dto: CharacterDto, scene: GameInstance) => {
        const unit = makeUnit(scene, { id: dto.id, name: dto.name, level: dto.level, items: dto.items })
        unit.boardX = dto.boardX
        unit.boardY = dto.boardY
        return unit
    })
    registry.random.mockImplementation((scene: GameInstance) => makeUnit(scene, { id: `first-${Math.random()}`, name: "mordred" }))
    registry.getAllRegistered.mockReturnValue(KNOWN_CHARACTERS)
    let offers = 0
    const offerDto = (name: string) => (id: string, level: number): CharacterDto => ({
        id: `${id}-${++offers}`,
        name,
        level,
        boardX: 0,
        boardY: 0,
        abilityDescription: "",
        baseCritDamageMultiplier: 1,
        items: [],
    })
    registry.randomDefinition.mockImplementation(() => ({ offerDto: offerDto("lizwan") }))
    registry.definition.mockImplementation((name: string) => ({ offerDto: offerDto(name) }))
    encounter.generateEncounter.mockImplementation(() => ({ monsters: [], isBoss: false }))
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    EventBus.removeAllListeners()
})

describe("loading a save written by version 1.13.2", () => {
    it("restores Adaptive Helm by key and shows the same name in the anvil offer", async () => {
        // Use the real catalog for this flow; only bias the draw among eligible items.
        const { ItemRegistry } = await import("../../src/game/systems/Items/ItemRegistry")
        const { ItemRegistry: catalog } = await vi.importActual<typeof import("../../src/game/systems/Items/ItemRegistry")>("../../src/game/systems/Items/ItemRegistry")
        vi.spyOn(ItemRegistry, "has").mockImplementation(catalog.has.bind(catalog))
        vi.spyOn(ItemRegistry, "create").mockImplementation(catalog.create.bind(catalog))
        vi.spyOn(ItemRegistry, "randomCompleted").mockImplementation(catalog.randomCompleted.bind(catalog))
        vi.spyOn(ItemRegistry, "randomArtifact").mockImplementation(catalog.randomArtifact.bind(catalog))
        vi.spyOn(RNG, "pick").mockImplementation((keys) => keys.find((key) => key === "adaptivehelm") ?? keys[0])

        loadFixtureSave()
        const progress = { ...JSON.parse(fixture("progress")), floor: 10, availableItems: ["adaptivehelm"] }
        localData.set("progress", JSON.stringify(progress))
        const { game } = createScene()
        Object.assign(game, { sys: { game: { device: { os: {} } } } })
        Object.assign(game.add, { image: deepNoop, rectangle: deepNoop })
        Object.assign(game.events, { once: vi.fn() })
        game.loadRun()

        const metadata = catalog.describe("adaptivehelm")
        expect(metadata.name).toBe("Adaptive Helm")
        expect([...game.inventory]).toMatchObject([{ ...metadata, name: "Adaptive Helm" }])
        expect(game.inventory.serialize()).toEqual(["adaptivehelm"])

        const offered: Item[] = []
        EventBus.once("choose-item-anvil", (choices: Item[]) => offered.push(...choices))
        game.handleArtifactsFloor()
        expect(offered.find((item) => item.key === "adaptivehelm")).toMatchObject({ ...metadata, name: "Adaptive Helm" })
    })

    it("restores board, bench, store, backpack, augments and progress", () => {
        loadFixtureSave()
        const savedBoard = JSON.parse(fixture("characters")) as CharacterDto[]
        const savedProgress = JSON.parse(fixture("progress"))
        const savedStore = JSON.parse(fixture("store")) as StoreItem[]
        const { game } = createScene()

        game.loadRun()
        const state = runState(game)

        // every saved unit is back, with its level and its items
        expect(state.board.map(({ id, level, items: keys }) => ({ id, level, items: keys }))).toEqual(
            savedBoard.map(({ id, level, items: keys }) => ({ id, level, items: keys })).sort((a, b) => a.id.localeCompare(b.id))
        )
        // pixel positions of the old format become distinct, allowed cells
        const occupied = state.board.map((unit) => worldToCell(geometry, unit.boardX, unit.boardY))
        expect(occupied.every((cell) => cell !== null && cell.row >= geometry.allowedRowStart)).toBe(true)
        expect(new Set(occupied.map((cell) => `${cell!.col}:${cell!.row}`)).size).toBe(state.board.length)
        // stored units carry no items and appear once
        expect(state.bench.map((dto) => dto.id)).toEqual(["bench-jadis", "bench-grok"])
        expect(state.bench.every((dto) => dto.items.length === 0 && dto.boardX === 0 && dto.boardY === 0)).toBe(true)
        expect(state.store).toEqual(savedStore)
        expect(state.backpack).toEqual(savedProgress.availableItems)
        expect(state.playerAugments).toEqual([["colossus", 5]])
        expect(state.enemyAugments).toEqual([["attacker", 6]])
        expect(state.progress).toEqual({ floor: savedProgress.floor, gold: savedProgress.playerGold, lives: savedProgress.playerLives, claimed: [] })
    })

    it("writes only the repairs, once each, and nothing partial while loading", () => {
        loadFixtureSave()
        const { game, team } = createScene()
        // bench, store and progress load inside the hydration window, like the board
        const hydratingWhile: boolean[] = []
        for (const part of [team.bench, team.store] as Array<{ load: (...args: never[]) => void }>) {
            const load = part.load.bind(part)
            part.load = (...args: never[]) => {
                hydratingWhile.push(game.isHydratingSavedRun)
                load(...args)
            }
        }

        game.loadRun()

        expect(hydratingWhile).toEqual([true, true])

        // Legacy progress receives the default arena alongside the board and bench repairs.
        expect(writesPerKey()).toEqual({ characters: 1, bench: 1, progress: 1 })
        // the repaired board is the loaded board, not a half-built one
        const board = JSON.parse(localData.get("characters")!) as CharacterDto[]
        expect(JSON.parse(localData.get("progress")!).record.comp).toEqual(board)
        expect(board.map((dto) => dto.id).sort()).toEqual(runState(game).board.map((unit) => unit.id))
        expect(game.isHydratingSavedRun).toBe(false)
        expect(game.runPersistence.isBatching).toBe(false)
    })

    it("reloads to the same run, and a second load writes nothing", () => {
        loadFixtureSave()
        const first = createScene()
        first.game.loadRun()
        const loaded = runState(first.game)
        const before = writes.length

        const { game } = reload()

        expect(runState(game)).toEqual(loaded)
        expect(writes.length).toBe(before)
    })
})

describe("reloading after each preparation action keeps the run", () => {
    function loaded() {
        loadFixtureSave()
        const scene = createScene()
        scene.game.loadRun()
        return scene
    }

    it.each([undefined, "not-json", JSON.stringify([...CREATURE_RIG_CATALOG.map(({ name }) => name), "unknown"])])("hydrates the complete run independently of the retired preference (%s)", preference => {
        const baseline = runState(loaded().game)
        if (preference !== undefined) localData.set("legacy-creature-visuals", preference)
        expect(runState(reload().game)).toEqual(baseline)
        expect(localData.get("legacy-creature-visuals")).toBe(preference)
    })

    it("repairs an oversized store once before presenting its first five valid offers", () => {
        const original = runState(loaded().game)
        const offer = original.store[0]
        const six = Array.from({ length: 6 }, (_, i) => ({ ...offer, sold: i === 2, character: { ...offer.character, id: `saved-${i}` } }))
        localData.set("store", JSON.stringify(six))
        const before = writes.length
        const expected = { ...original, store: six.slice(0, 5) }
        const published: number[] = []
        EventBus.on("character-store", (items: StoreItem[]) => published.push(items.length))
        expect(runState(reload().game)).toEqual(expected)
        expect(JSON.parse(localData.get("store")!)).toEqual(expected.store)
        expect(runState(reload().game)).toEqual(expected)
        expect(published[0]).toBe(5)
        expect(writesPerKey(before)).toEqual({ store: 1 })
    })

    it("repairs stale unsold offers by board and bench ID once before showing the store", () => {
        const original = runState(loaded().game)
        const offer = original.store.find((item) => !item.sold)!
        const stale = ["unit-nala", "bench-grok", "available"].map((id) => ({ ...offer, character: { ...offer.character, id } }))
        localData.set("store", JSON.stringify(stale))
        const before = writes.length
        const expected = { ...original, store: stale.map((item) => ({ ...item, sold: item.character.id !== "available" })) }
        const presentations: boolean[][] = []
        EventBus.on("character-store", (items: StoreItem[]) => presentations.push(items.map((item) => item.sold)))
        expect(runState(reload().game)).toEqual(expected)
        expect(presentations).toEqual([[true, true, false]])
        expect(JSON.parse(localData.get("store")!)).toEqual(expected.store)
        expect(runState(reload().game)).toEqual(expected)
        expect(writesPerKey(before)).toEqual({ store: 1 })
    })

    it("after a purchase", () => {
        const { game } = loaded()
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        const gold = game.playerGold

        expect(game.playerTeam.store.buy(offer.character.id, {kind:"bench"})).toBe(true)
        const after = runState(game)

        expect(after.progress.gold).toBe(gold - offer.cost)
        expect(runState(reload().game)).toEqual(after)
    })

    it('persists the automatic placement, cost and sale together after pending writes', () => {
        const {game,team} = loaded()
        const index = team.store.items.findIndex(i=>!i.sold && !team.bench.wouldLevelUp(i.character.name,i.character.level,i.character.id).wouldLevelUp)
        const {character:{id},cost}=team.store.items[index]
        const gold=game.playerGold
        const from=writes.length
        game.runPersistence.batch(()=>{
            team.store.save()
            game.saveProgress()
            game.savePlayerCharacters(team.getChildren().map(unit=>unit.getDto()))
            expect(team.store.buyAutomatic(id,index)).toMatchObject({unit:{id}})
            expect(writes.length).toBe(from)
        })
        const {boardX,boardY}=team.getById(id)!
        // Loading repairs consumed offers. Check the journal before that repair can mask a stale write.
        expect(JSON.parse(localData.get('store')!)[index].sold).toBe(true)
        const resumed=reload()
        expect(resumed.team.getById(id)).toMatchObject({boardX,boardY})
        expect(resumed.game.playerGold).toBe(gold-cost)
        expect(resumed.team.store.items[index].sold).toBe(true)
    })

    it("cancels board gestures before pausing the game", () => {
        const { game, team } = loaded()
        const unit = team.getChildren()[0]
        const pause = vi.fn()
        Object.assign(game, { game: { pause } })
        game.onPause()
        expect(unit.cancelPendingDrag).toHaveBeenCalledBefore(pause)
    })

    it.each(['click','drag'])("flushes a redirected purchase once and reloads the paid reserve copy (%s)", gesture => {
        loadFixtureSave()
        const { game, team } = createScene()
        const [unit] = JSON.parse(fixture("characters"))
        const count = team.maxBoardWith({ adding: { level: 1 } })
        localData.set("characters", JSON.stringify(Array.from({ length: count }, (_, i) => ({ ...unit, id: `full-${i}`, level: 1, items: [] }))))
        localData.set("bench", "[]")
        game.loadRun()
        const offer = team.store.items.find(o => !o.sold && o.character.name !== unit.name)!
        const id = offer.character.id
        const gold = game.playerGold
        const from = writes.length
        game.runPersistence.batch(() => {
            team.bench.save()
            team.store.save()
            game.saveProgress()
            if (gesture === 'click') expect(team.store.buyAutomatic(id,team.store.items.indexOf(offer))).toMatchObject({id})
            else expect(team.store.buy(id, { kind: "board", cell: cells[cells.length - 1] })).toBe(true)
            expect(writes.length).toBe(from)
        })
        expect(writesPerKey(from)).toEqual({ bench: 1, store: 1, progress: 1 })
        expect(JSON.parse(localData.get('store')!)[team.store.items.indexOf(offer)].sold).toBe(true)
        const resumed = reload()
        expect(resumed.team.bench.characters).toMatchObject([{ id, items: [], boardX: 0, boardY: 0 }])
        expect(resumed.team.store.items.find(o => o.character.id === id)?.sold).toBe(true)
        expect(resumed.team.store.buy(id, { kind: "bench" })).toBe(false)
        expect(resumed.game.playerGold).toBe(gold - offer.cost)
        expect(runState(resumed.game).board).toEqual(runState(game).board)
    })

    it("after a swap between the bench and the board", () => {
        const { game, team } = loaded()
        const occupant = team.getById("unit-nala")!
        const stored = team.bench.getCharacter("bench-grok")!
        const point = { x: occupant.boardX, y: occupant.boardY }
        const backpack = game.inventory.serialize().length
        const from = writes.length

        expect(team.enterFromBench(registry.load(stored, game), point, occupant)).toBe(true)
        const after = runState(game)

        expect(after.board.map((unit) => unit.id)).toContain("bench-grok")
        expect(after.bench.map((dto) => dto.id)).toContain("unit-nala")
        // the occupant's items went to the backpack once
        expect(after.backpack).toHaveLength(backpack + 2)
        // the swap is saved once per key
        expect(Object.values(writesPerKey(from)).every((count) => count === 1)).toBe(true)
        expect(runState(reload().game)).toEqual(after)
    })

    it("after a fusion", () => {
        const { game, team, flushTweens } = loaded()
        // two copies of the bought unit already stand on the board
        const offer = game.playerTeam.store.items.find((item) => !item.sold && item.character.name === "clover")!
        team.add(makeUnit(game, { id: "clover-2", name: "clover", level: offer.character.level }) as never)
        const copies = () => team.getChildren().filter((unit) => unit.name === "clover")

        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})
        flushTweens()
        const after = runState(game)

        expect(copies()).toHaveLength(1)
        expect(copies()[0].level).toBe(offer.character.level + 1)
        expect(runState(reload().game)).toEqual(after)
    })

    it("a reload between the fusion's animation steps sees the whole fusion or none of it", () => {
        const { game, team, runNextTween, pendingTweens } = loaded()
        const offer = game.playerTeam.store.items.find((item) => !item.sold && item.character.name === "clover")!
        const level = offer.character.level
        // the donor brings an item, which must exist exactly once at every step
        team.add(makeUnit(game, { id: "clover-2", name: "clover", level, items: ["rod"] }) as never)
        const rods = () => {
            const board = JSON.parse(localData.get("characters")!) as CharacterDto[]
            const bag = JSON.parse(localData.get("progress")!).availableItems as string[]
            return [...board.flatMap((dto) => dto.items), ...bag].filter((key) => key === "rod").length
        }
        const savedClovers = () => {
            const board = JSON.parse(localData.get("characters")!) as CharacterDto[]
            return board.filter((dto) => dto.name === "clover").map((dto) => dto.level)
        }
        const rodsBefore = rods()

        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})
        expect(savedClovers()).toEqual([level, level, level])

        const steps: number[][] = []
        while (pendingTweens() > 0) {
            runNextTween()
            steps.push(savedClovers())
            expect(rods()).toBe(rodsBefore)
            if (pendingTweens() > 0) {
                // a reload in the middle of the animation: the three copies, nothing lost
                const { game: reloaded } = reload()
                expect(reloaded.playerTeam.getChildren().filter((unit) => unit.name === "clover").map((unit) => unit.level)).toEqual([level, level, level])
                expect([...reloaded.playerTeam.getChildren().flatMap((unit) => unit.getDto().items), ...reloaded.inventory.serialize()].filter((key) => key === "rod")).toHaveLength(rodsBefore)
            }
        }

        // every intermediate save is the state before the fusion; the last one is the fusion done
        expect(steps.slice(0, -1).every((step) => step.length === 3 && step.every((saved) => saved === level))).toBe(true)
        expect(steps.at(-1)).toEqual([level + 1])
        expect(rods()).toBe(rodsBefore)
    })

    it("after the end of a round", () => {
        const { game, enemyTeam, frame } = loaded()
        const floor = game.floor

        game.startRound()
        frame()
        enemyTeam.wiped = true
        game.finishRound()
        frame()
        const after = runState(game)

        expect(after.progress.floor).toBe(floor + 1)
        expect(runState(reload().game)).toEqual(after)
    })
})

describe("incomplete saves keep every valid record", () => {
    it("drops only the removed item, augment and unit, and fixes invalid numbers", () => {
        const progress = JSON.parse(fixture("progress"))
        progress.availableItems = ["sword", "removed-item", "bow"]
        progress.playerAugments.push({ ...progress.playerAugments[0], name: "removed-augment" })
        progress.playerGold = "lots"
        const board = JSON.parse(fixture("characters")) as Array<Record<string, unknown>>
        delete board[0].items
        board[2].items = ["belt", "removed-item"]
        board.push({ ...board[1], id: "unit-gone", name: "removed-character" })
        localData.set("progress", JSON.stringify(progress))
        localData.set("characters", JSON.stringify(board))
        localData.set("bench", fixture("bench"))
        localData.set("store", fixture("store"))
        const { game } = createScene()

        game.loadRun()
        const state = runState(game)

        expect(state.backpack).toEqual(["sword", "bow"])
        expect(state.playerAugments).toEqual([["colossus", 5]])
        expect(state.progress.floor).toBe(progress.floor)
        expect(state.progress.lives).toBe(progress.playerLives)
        expect(state.progress.gold).toBe(STARTING_PLAYER_GOLD)
        expect(state.board.map((unit) => unit.id)).toEqual(["unit-clover", "unit-maximus", "unit-nala"])
        expect(state.board.find((unit) => unit.id === "unit-nala")!.items).toEqual([])
        expect(state.board.find((unit) => unit.id === "unit-maximus")!.items).toEqual(["belt"])
        // the fixed save is written back once and reloads the same
        expect(writesOf("progress")).toBe(1)
        expect(writesOf("characters")).toBe(1)
        expect(runState(reload().game)).toEqual(state)
    })

    it("an unreadable key does not erase the other keys", () => {
        localData.set("progress", fixture("progress"))
        localData.set("characters", fixture("characters"))
        localData.set("bench", "{broken")
        localData.set("store", "not json")
        const { game } = createScene()

        game.loadRun()
        const state = runState(game)

        expect(state.board).toHaveLength(3)
        expect(state.backpack).toEqual(JSON.parse(fixture("progress")).availableItems)
        expect(state.bench).toEqual([])
        // the unreadable bench is left as it is; the store gets new offers
        expect(localData.get("bench")).toBe("{broken")
        expect(state.store.length).toBeGreaterThan(0)
        expect(JSON.parse(localData.get("store")!)).toEqual(state.store)
        const original = JSON.parse(fixture("progress"))
        const repaired = JSON.parse(localData.get("progress")!)
        expect(repaired).toMatchObject({ ...original, configuration: { arenaSizeId: 'classic' },
            record: { floor: original.floor, finishedAt: 0, augments: original.playerAugments } })
        expect(repaired.record.comp).toHaveLength(state.board.length)
    })

    it("keeps an intentionally empty board on an arena replay without granting a random unit", () => {
        loadFixtureSave()
        localData.set("characters", "[]")
        const { game } = createScene()
        Object.assign(game, { arenaDebug: { changing: true, replay: { seed: 1 } } })
        game.loadRun()
        expect(game.playerTeam.getLength()).toBe(0)
        expect(writesOf("characters")).toBe(0)
    })

    it("recovers excess units without merging duplicates or returning their equipment twice", () => {
        loadFixtureSave()
        const [unit] = JSON.parse(fixture("characters"))
        const { game } = createScene()
        const count = game.playerTeam.maxBoardWith({adding:{level:1}}) + 3
        const dtos = Array.from({length:count},(_,i)=>({...unit,id:`overflow-${i}`,level:1,items:i===count-1?['bow']:[]}))
        localData.set('characters',JSON.stringify(dtos))
        localData.set('bench','[]')
        game.loadRun()
        const recovered = game.playerTeam.bench.characters
        expect(recovered).toHaveLength(3)
        expect(recovered.map(c=>c.id)).toEqual(dtos.slice(-3).map(c=>c.id))
        for (const dto of recovered) expect(dto).toMatchObject({items:[],boardX:0,boardY:0})
        const progress=JSON.parse(localData.get('progress')!)
        expect(progress.availableItems).toEqual([...JSON.parse(fixture('progress')).availableItems,'bow'])
        expect(progress.record.comp).toEqual(JSON.parse(localData.get('characters')!))
        const next=createScene()
        next.game.loadRun()
        expect(next.game.inventory.serialize()).toEqual(progress.availableItems)
        expect(writesOf('bench')).toBe(1)
    })

    it("a new run (empty storage) gets a first unit and new offers, saved once each", () => {
        const { game } = createScene()

        game.loadRun()

        expect(game.playerTeam.getLength()).toBe(1)
        expect(game.playerTeam.store.items.length).toBeGreaterThan(0)
        expect(writesOf("characters")).toBe(1)
        expect(writesOf("store")).toBe(1)
        expect(writesOf("progress")).toBe(0)
    })
})

describe("round transitions through the scene", () => {
    const configuration = { mode: 'infinite-tower', arenaSizeId: 'expanded', appearance: { theme: 'abyssal-void', seed: 83 } }
    function started(options: { floor?: number; lives?: number } = {}) {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.configuration = configuration
        if (options.floor !== undefined) progress.floor = options.floor
        if (options.lives !== undefined) progress.playerLives = options.lives
        localData.set("progress", JSON.stringify(progress))
        const scene = createScene()
        scene.game.loadRun()
        writes.length = 0
        expect(scene.game.startRound()).toBe(true)
        return scene
    }

    const wipePlayers = (game: GameInstance) => {
        for (const unit of game.playerTeam.getChildren()) unit.active = false
    }

    it("writes nothing while the battle runs, whatever the number of frames", () => {
        const { game, frame } = started()

        for (let index = 0; index < 600; index++) frame()

        expect(game.state).toBe("fighting")
        expect(writes).toEqual([])
    })

    it("applies a fast victory once and saves each key once", () => {
        const { game, enemyTeam, frame } = started()
        const before = { floor: game.floor, gold: game.playerGold, lives: game.playerLives }

        frame()
        enemyTeam.wiped = true
        game.finishRound()
        game.finishRound()
        expect(game.state).toBe("idle")
        frame()
        frame()

        expect(game.floor).toBe(before.floor + 1)
        expect(game.playerGold).toBe(before.gold + calculateFloorVictoryReward(before.floor, true).totalGold)
        expect(game.playerLives).toBe(before.lives)
        expect(Object.values(writesPerKey()).every((count) => count === 1)).toBe(true)
        expect(writesOf("progress")).toBe(1)
        expect(JSON.parse(localData.get("progress")!)).toMatchObject({ floor: before.floor + 1, playerGold: game.playerGold })
    })

    it("a victory reached after the battle time ran out sped the game up and gets no fast bonus", () => {
        const { game, enemyTeam, frame } = started()
        const before = { floor: game.floor, gold: game.playerGold }

        while (!game.battleTimer.isExpired) frame(defaultBattleTimerOptions.durationMs / 20)
        frame()
        expect(game.state).toBe("fighting")
        expect(game.combatClock.speed).toBeGreaterThan(1)

        enemyTeam.wiped = true
        game.finishRound()
        frame()

        expect(game.playerGold).toBe(before.gold + calculateFloorVictoryReward(before.floor, false).totalGold)
        expect(game.combatClock.speed).toBe(1)
    })

    it("a boss floor victory adds its lives once", () => {
        const boss = Array.from({ length: 30 }, (_, index) => index + 1).find(isBossFloor)!
        const { game, enemyTeam, frame } = started({ floor: boss })
        const lives = game.playerLives

        enemyTeam.wiped = true
        game.finishRound()
        frame()
        frame()

        expect(game.playerLives).toBe(lives + calculateFloorVictoryExtraLives(boss))
        expect(game.floor).toBe(boss + 1)
        expect(writesOf("progress")).toBe(1)
    })

    it("a defeat takes one life and grants the consolation once, on the same floor", () => {
        const { game, frame } = started()
        const before = { floor: game.floor, gold: game.playerGold, lives: game.playerLives }

        wipePlayers(game)
        game.finishRound()
        frame()
        frame()

        expect(game.playerLives).toBe(before.lives - 1)
        expect(game.playerGold).toBe(before.gold + calculateDefeatConsolationGold(before.floor))
        expect(game.floor).toBe(before.floor)
        expect(game.state).toBe("idle")
        expect(Object.values(writesPerKey()).every((count) => count === 1)).toBe(true)
    })

    it("losing the last life records the run once and starts a new one, saved once per key", () => {
        const { game, frame } = started({ lives: 1 })
        const gameOvers = vi.fn()
        EventBus.on("gameover", gameOvers)

        wipePlayers(game)
        game.finishRound()
        frame()
        frame()

        expect(gameOvers).toHaveBeenCalledTimes(1)
        expect(JSON.parse(localData.get('progress')!).configuration).toEqual(configuration)
        const records = JSON.parse(localData.get("gamerecords")!)
        expect(records).toHaveLength(1)
        // the record keeps the names the player saw, item by item, next to the saved keys
        expect(records[0].comp.flatMap((unit: { items: string[] }) => unit.items).length).toBeGreaterThan(0)
        for (const unit of records[0].comp) {
            expect(unit.displayName).toBe(characterDisplayName(unit.name))
            expect(unit.itemNames).toEqual(unit.items.map((key: string) => `name of ${key}`))
        }
        expect(runState(game).progress).toEqual({ floor: 1, gold: STARTING_PLAYER_GOLD, lives: STARTING_PLAYER_LIVES, claimed: [] })
        expect(game.inventory.serialize()).toEqual([])
        expect(game.playerTeam.bench.characters).toEqual([])
        expect(game.playerTeam.getLength()).toBe(1)
        expect(Object.values(writesPerKey()).every((count) => count === 1)).toBe(true)
        expect(runState(reload().game)).toEqual(runState(game))
    })

    it("keeps the last complete save when the transition fails halfway", () => {
        const { game, enemyTeam, frame } = started()
        const saved = new Map(localData)
        encounter.generateEncounter.mockImplementationOnce(() => {
            throw new Error("encounter failed")
        })

        enemyTeam.wiped = true
        game.finishRound()
        expect(() => frame()).toThrow("encounter failed")

        expect(writes.filter(([key]) => key !== "gamerecords")).toEqual([])
        expect(new Map(localData)).toEqual(saved)
        // a reload plays the same floor again, without the reward
        const { game: reloaded } = reload()
        expect(runState(reloaded).progress.floor).toBe(JSON.parse(saved.get("progress")!).floor)
        expect(runState(reloaded).progress.gold).toBe(JSON.parse(saved.get("progress")!).playerGold)
    })

    it("offers the item choice of an item-choice floor once and grants the claimed item once", () => {
        const floor = 10
        const { game, enemyTeam, frame } = started({ floor: floor - 1 })
        const offers: Array<Array<{ key: string }>> = []
        EventBus.on("choose-item-anvil", (offered: Array<{ key: string }>) => offers.push(offered))

        enemyTeam.wiped = true
        game.finishRound()
        frame()
        frame()
        expect(game.floor).toBe(floor)
        expect(offers).toHaveLength(1)
        const key = offers[0][0].key
        const backpack = game.inventory.serialize().length
        const from = writes.length

        const { id } = game.runProgression.nextItemChoice!
        expect(game.claimItemChoice("floor", id, key)).toBe(true)
        expect(game.claimItemChoice("floor", id, key)).toBe(false)
        expect(game.claimItemChoice("floor", id, "sword")).toBe(false)

        expect(game.inventory.serialize()).toHaveLength(backpack + 1)
        expect(writesOf("progress", from)).toBe(1)
        expect(runState(reload().game).progress.claimed).toEqual([floor])
        // the claimed floor does not offer the choice again
        game.handleArtifactsFloor()
        expect(offers).toHaveLength(1)
    })
})

describe("item augments", () => {
    it.each(["floor", "augment"] as const)("claims %s first with overlapping mixed offers", first => {
        loadFixtureSave()
        const { game } = reload()
        game.floor = 10
        const before = game.inventory.serialize()
        const augment = new ArtifactAndCompletedAnvilAugment()
        game.runProgression.offerAugments([augment])
        game.chooseAugment(augment)
        game.handleArtifactsFloor()
        const choices = game.runProgression.pendingItemChoices!
        expect(game.runProgression.nextItemChoice?.source).toBe("augment")
        const other = first === "floor" ? "augment" : "floor"
        const key = choices[first]!.keys[0]
        expect(choices[other]!.keys).toContain(key)
        expect(game.claimItemChoice(first, choices[first]!.id, key)).toBe(true)
        const resumed = reload().game
        resumed.handleArtifactsFloor()
        expect(resumed.claimedItemChoiceFloors.has(10)).toBe(first === "floor")
        expect(resumed.runProgression.nextItemChoice).toEqual({ source: other, ...choices[other] })
        expect(resumed.claimItemChoice(first, choices[first]!.id, key)).toBe(false)
        expect(resumed.claimItemChoice(other, choices[other]!.id, key)).toBe(true)
        expect(reload().game.inventory.serialize()).toEqual([...before, key, key])
    })

    it("locks an augment anvil through round resolution", () => {
        loadFixtureSave()
        const { game } = reload()
        const augment = new AnvilAugment("component")
        game.runProgression.offerAugments([augment])
        game.chooseAugment(augment)
        const { id, keys } = game.runProgression.nextItemChoice!
        game.startRound()
        const from = writes.length
        expect(game.claimItemChoice("augment", id, keys[0])).toBe(false)
        game.finishRound()
        expect(game.claimItemChoice("augment", id, keys[0])).toBe(false)
        expect(game.hasItemChoice()).toBe(true)
        expect(writes.length).toBe(from)
    })
    it.each(["component", "completed", "artifact", "mixed"] as const)("delivers the chosen %s item once", type => {
        loadFixtureSave()
        const { game } = reload()
        const augment = type === "mixed" ? new ArtifactAndCompletedAnvilAugment() : new AnvilAugment(type)
        const before = game.inventory.serialize()
        const keys: string[] = []
        EventBus.once("choose-item-anvil", (list: Item[]) => keys.push(...list.map(item => item.key)))
        game.runProgression.offerAugments([augment])
        expect(game.chooseAugment(augment)).toBe(true)
        expect(new Set(keys).size).toBe(5)
        expect(game.hasItemChoice()).toBe(true)
        const offer = game.runProgression.pendingItemChoices?.augment!
        expect(offer.keys).toEqual(keys)
        const resumed = reload().game
        expect(resumed.runProgression.pendingItemChoices?.augment).toEqual(offer)
        const from = writes.length
        expect(resumed.claimItemChoice("augment", offer.id, "outside")).toBe(false)
        expect(resumed.claimItemChoice("augment", offer.id, keys[3])).toBe(true)
        expect(resumed.claimItemChoice("augment", offer.id, keys[0])).toBe(false)
        expect(writesOf("progress", from)).toBe(1)
        expect(resumed.inventory.serialize()).toEqual([...before, keys[3]])
        expect(resumed.claimedItemChoiceFloors.size).toBe(0)
        const after = reload().game
        expect(after.hasItemChoice()).toBe(false)
        expect(after.inventory.serialize()).toEqual([...before, keys[3]])
    })

    it.each([[1, ["sword"]], [2, ["sword", "sword"]], [3, ["deathblade"]], [5, ["radiantblade"]]] as const)("direct reward %i survives reload", (value, keys) => {
        loadFixtureSave()
        const { game } = reload()
        const before = game.inventory.serialize()
        const augment = AugmentsRegistry.create("item")
        augment.values.items = value
        game.runProgression.offerAugments([augment])
        expect(game.chooseAugment(augment)).toBe(true)
        expect(game.hasItemChoice()).toBe(false)
        expect(game.inventory.serialize()).toEqual([...before, ...keys])
        expect(reload().game.inventory.serialize()).toEqual([...before, ...keys])
    })
})

describe("augment rerolls", () => {
    it("applies exactly the replacement once, even when it has the original name", () => {
        loadFixtureSave()
        const { game, team } = createScene()
        game.loadRun()
        const original = AugmentsRegistry.create("colossus")
        const replacement = AugmentsRegistry.create("colossus")
        game.runProgression.offerAugments([original])
        const add = vi.spyOn(team, "addAugment")
        const draw = vi.spyOn(AugmentsRegistry, "random").mockReturnValueOnce(replacement)
        try {
            const result = game.rerollAugment(0, original)
            expect(result).toBe(replacement)
            expect(game.chooseAugment(original)).toBe(false)
            expect(game.chooseAugment(result!)).toBe(true)
            expect(game.chooseAugment(result!)).toBe(false)
            expect(add).toHaveBeenCalledTimes(1)
            expect(add.mock.calls[0][0]).toBe(replacement)
        } finally {
            draw.mockRestore()
            add.mockRestore()
        }
    })
})

describe("preparation stays locked during combat", () => {
    it("refuses buying, rerolling, selling, benching, summoning, items and augments while fighting", () => {
        loadFixtureSave()
        const { game, team } = createScene()
        game.loadRun()
        const augment = AugmentsRegistry.create("colossus")
        game.runProgression.offerAugments([augment])
        game.startRound()
        const before = runState(game)
        const from = writes.length

        const offer = team.store.items.find((item) => !item.sold)!
        const unit = team.getById("unit-nala")!
        expect(team.store.buy(offer.character.id, {kind:"bench"})).toBe(false)
        expect(team.store.shuffle(false)).toBe(false)
        expect(team.store.sell(unit as never)).toBe(false)
        expect(team.bench.sell("bench-grok")).toBe(false)
        expect(team.benchCharacter(unit as never)).toBe(false)
        expect(team.bench.summon("bench-grok")).toBe(false)
        expect(team.canBench(unit as never)).toBe(false)
        expect(game.canRearrangeItems()).toBe(false)
        expect(game.rerollAugment(0, augment)).toBeUndefined()
        expect(game.chooseAugment(augment)).toBe(false)
        expect(game.roundFlow.canPrepare()).toBe(false)

        expect(runState(game)).toEqual(before)
        expect(writes.length).toBe(from)

        // back in preparation, the same offer is accepted
        game.state = "idle"
        expect(game.chooseAugment(augment)).toBe(true)
        expect(game.chooseAugment(augment)).toBe(false)
        expect(Array.from(team.augments)).toContain(augment)
    })

    it("refuses the special item choice during combat and accepts it back in preparation", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        const { id } = game.runProgression.offerItemChoice(["deathblade"])
        game.startRound()
        const backpack = game.inventory.serialize()
        const from = writes.length

        expect(game.claimItemChoice("floor", id, "deathblade")).toBe(false)

        expect(game.inventory.serialize()).toEqual(backpack)
        expect(game.claimedItemChoiceFloors.size).toBe(0)
        expect(writes.length).toBe(from)
        expect(game.hasItemChoice()).toBe(true)

        game.state = "idle"
        expect(game.claimItemChoice("floor", id, "deathblade")).toBe(true)
        expect(game.inventory.serialize()).toEqual([...backpack, "deathblade"])
    })

    it("refuses a new fight and the preparation between the lethal blow and the resolution", () => {
        loadFixtureSave()
        const { game, enemyTeam, frame } = createScene()
        game.loadRun()
        game.startRound()
        const floor = game.floor
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!

        enemyTeam.wiped = true
        game.finishRound()
        // the state is already idle, but the outcome waits for the next frame
        expect(game.state).toBe("idle")
        expect(game.requestStartRound()).toBe(false)
        expect(game.canPrepare()).toBe(false)
        expect(game.playerTeam.store.buy(offer.character.id, {kind:"bench"})).toBe(false)
        expect(game.state).toBe("idle")

        frame()

        expect(game.floor).toBe(floor + 1)
        expect(game.canPrepare()).toBe(true)
        expect(game.requestStartRound()).toBe(true)
        expect(game.state).toBe("fighting")
    })

    it("does not start a fight while a fusion is still animating", () => {
        loadFixtureSave()
        const { game, team, flushTweens } = createScene()
        game.loadRun()
        const offer = game.playerTeam.store.items.find((item) => !item.sold && item.character.name === "clover")!
        team.add(makeUnit(game, { id: "clover-2", name: "clover", level: offer.character.level }) as never)
        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})

        expect(game.requestStartRound()).toBe(false)
        flushTweens()
        expect(game.requestStartRound()).toBe(true)
    })
})

describe("a failed write never leaves a half-saved run", () => {
    it("a purchase whose progress write fails reloads as the whole purchase", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        failingKeys.add("progress")

        expect(game.playerTeam.store.buy(offer.character.id, {kind:"bench"})).toBe(true)
        const after = runState(game)

        // the keys alone hold the new board and store with the old gold; the pending commit completes them
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(true)
        expect(runState(reload().game)).toEqual(after)
        // once storage has room again, loading finishes the commit
        failingKeys.clear()
        const { game: recovered } = reload()
        expect(runState(recovered)).toEqual(after)
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(false)
        expect(JSON.parse(localData.get("progress")!).playerGold).toBe(after.progress.gold)
    })

    it("a purchase that can't be saved at all reloads as before the purchase", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        // copied: the live bench and store change in place
        const before = JSON.parse(JSON.stringify(runState(game)))
        const stored = storedRun()
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        failingKeys.add(RUN_JOURNAL_KEY)

        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})

        expect(storedRun()).toEqual(stored)
        failingKeys.clear()
        expect(runState(reload().game)).toEqual(before)
    })

    it("a purchase that could not be saved is not lost or half-saved by a later augment choice", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        const before = JSON.parse(JSON.stringify(runState(game)))
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        const augment = AugmentsRegistry.create("colossus")
        game.runProgression.offerAugments([augment])
        failingKeys.add(RUN_JOURNAL_KEY)

        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})
        // the augment saves only the progress, which alone would fit
        expect(game.chooseAugment(augment)).toBe(true)

        // nothing reached storage: a reload is the run before both actions, gold included
        failingKeys.clear()
        expect(runState(reload().game)).toEqual(before)
    })

    it("a purchase that could not be saved is written whole with the next save once there is room", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        const augment = AugmentsRegistry.create("colossus")
        game.runProgression.offerAugments([augment])
        failingKeys.add(RUN_JOURNAL_KEY)
        game.playerTeam.store.buy(offer.character.id, {kind:"bench"})

        failingKeys.clear()
        expect(game.chooseAugment(augment)).toBe(true)
        const after = runState(game)

        expect(after.bench.map((dto) => dto.id).concat(after.board.map((unit) => unit.id))).toContain(offer.character.id)
        expect(runState(reload().game)).toEqual(after)
    })

    it("a scene restart drops the unsaved purchase, so a later progress save can't write part of it", () => {
        loadFixtureSave()
        const { game } = createScene()
        game.loadRun()
        const before = JSON.parse(JSON.stringify(runState(game)))
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        failingKeys.add(RUN_JOURNAL_KEY)
        expect(game.playerTeam.store.buy(offer.character.id, {kind:"bench"})).toBe(true)
        const replacedTeam = game.playerTeam

        // the same scene instance restarts (e.g. after a soak): runtime state reset as Game.create does,
        // a new team and the run reloaded from storage
        ;(game as unknown as { resetRuntimeRunState(): void }).resetRuntimeRunState()
        game.enemyTeam.augments.clear()
        const team = new PlayerTeam(game, true)
        Object.assign(team, { damageChart: { reset: vi.fn(), flush: vi.fn(), dispose: vi.fn() } })
        game.playerTeam = team
        game.loadRun()
        expect(game.runPersistence.hasUnsavedChanges).toBe(false)
        expect(JSON.parse(JSON.stringify(runState(game)))).toEqual(before)

        // with room again, a save of the progress alone writes only the reloaded run
        failingKeys.clear()
        game.saveProgress()

        expect(replacedTeam).not.toBe(game.playerTeam)
        expect(runState(reload().game)).toEqual(before)
    })

    it("a paid refresh whose progress write fails keeps offers, gold and PRD counter together", () => {
        loadFixtureSave()
        const { game } = reload()
        vi.spyOn(RNG, "characterLevel").mockReturnValue(1)
        const fractions = [0.99, 0, 0]
        vi.spyOn(RNG, "fraction").mockImplementation(() => fractions.shift() ?? 0)
        failingKeys.add("progress")

        expect(game.playerTeam.store.shuffle(false)).toBe(true)
        const offers = structuredClone(game.playerTeam.store.items)
        const gold = game.playerGold
        const misses = game.runProgression.storePrdMisses
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(true)

        failingKeys.clear()
        const { game: recovered } = reload()
        expect(recovered.playerTeam.store.items).toEqual(offers)
        expect(recovered.playerGold).toBe(gold)
        expect(recovered.runProgression.storePrdMisses).toBe(misses)
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(false)
    })

    it("restores store PRD state from save, preserves it on reload and resets it for a new run", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.storePrdMisses = 5
        localData.set("progress", JSON.stringify(progress))
        const { game } = reload()
        expect(game.runProgression.storePrdMisses).toBe(5)
        const savedStore = JSON.parse(localData.get("store")!) as StoreItem[]
        const savedProgress = JSON.parse(localData.get("progress")!) as { storePrdMisses?: number }

        vi.spyOn(RNG, "fraction")
        vi.spyOn(RNG, "characterLevel")
        const { game: resumed } = reload()
        expect(resumed.runProgression.storePrdMisses).toBe(5)
        expect(resumed.playerTeam.store.items).toEqual(savedStore)
        expect(RNG.fraction).not.toHaveBeenCalled()
        expect(RNG.characterLevel).not.toHaveBeenCalled()
        expect(savedProgress.storePrdMisses).toBe(5)

        // An old progress without the field starts at zero.
        delete progress.storePrdMisses
        localData.set("progress", JSON.stringify(progress))
        expect(reload().game.runProgression.storePrdMisses).toBe(0)
    })

    it("recovers a missing store without advancing the stored PRD counter", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.storePrdMisses = 5
        localData.set("progress", JSON.stringify(progress))
        localData.delete("store")
        vi.spyOn(RNG, "characterLevel").mockReturnValue(1)
        vi.spyOn(RNG, "fraction").mockReturnValue(0.5)

        const { game } = reload()

        expect(game.playerTeam.store.items).toHaveLength(5)
        expect(game.runProgression.storePrdMisses).toBe(5)
        expect(JSON.parse(localData.get("store")!)).toHaveLength(5)
        expect(JSON.parse(localData.get("progress")!).storePrdMisses).toBe(5)
    })

    it("restores a partially invalid store without replacing its valid offers or the PRD counter", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.storePrdMisses = 3
        localData.set("progress", JSON.stringify(progress))
        const offers = JSON.parse(fixture("store")) as StoreItem[]
        offers[1] = { ...offers[1], cost: "free" as unknown as number }
        localData.set("store", JSON.stringify(offers))
        vi.spyOn(RNG, "fraction")
        vi.spyOn(RNG, "characterLevel")

        const { game } = reload()

        expect(game.playerTeam.store.items.map((item) => item.character.id)).toEqual(
            offers.filter((_, index) => index !== 1).slice(0, 5).map((item) => item.character.id),
        )
        expect(game.runProgression.storePrdMisses).toBe(3)
        expect(RNG.fraction).not.toHaveBeenCalled()
        expect(RNG.characterLevel).not.toHaveBeenCalled()
    })

    it("a free defeat refresh keeps defeated field units in the composition and resets the PRD on a relevant offer", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.playerLives = 2
        progress.storePrdMisses = 5
        localData.set("progress", JSON.stringify(progress))
        const { game, frame } = createScene()
        game.loadRun()
        vi.spyOn(RNG, "characterLevel").mockReturnValue(1)
        const fractions = [0.999, 0.4, 0, 0]
        vi.spyOn(RNG, "fraction").mockImplementation(() => fractions.shift() ?? 0)
        const goldBefore = game.playerGold

        game.startRound()
        for (const unit of game.playerTeam.getChildren()) unit.active = false
        game.finishRound()
        frame()
        frame()

        expect(game.playerGold).toBe(goldBefore + calculateDefeatConsolationGold(progress.floor))
        expect(game.runProgression.storePrdMisses).toBe(0)
        expect(game.playerTeam.store.items.map((item) => item.character.name)).toEqual(
            expect.arrayContaining(["clover"]),
        )
        expect(JSON.parse(localData.get("progress")!).storePrdMisses).toBe(0)
    })

    it("a free victory refresh updates and persists the PRD counter without charge", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.storePrdMisses = 5
        localData.set("progress", JSON.stringify(progress))
        const { game, enemyTeam, frame } = createScene()
        game.loadRun()
        vi.spyOn(RNG, "characterLevel").mockReturnValue(1)
        const fractions = [0.999, 0.4, 0, 0]
        vi.spyOn(RNG, "fraction").mockImplementation(() => fractions.shift() ?? 0)
        const goldBefore = game.playerGold

        game.startRound()
        enemyTeam.wiped = true
        game.finishRound()
        frame()
        frame()

        expect(game.playerGold).toBeGreaterThanOrEqual(goldBefore)
        expect(game.runProgression.storePrdMisses).toBe(0)
        expect(JSON.parse(localData.get("progress")!).storePrdMisses).toBe(0)
    })

    it("zeroes the store PRD counter after the last life is lost", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.playerLives = 1
        progress.storePrdMisses = 5
        localData.set("progress", JSON.stringify(progress))
        const { game, frame } = createScene()
        game.loadRun()
        game.startRound()
        for (const unit of game.playerTeam.getChildren()) unit.active = false
        game.finishRound()
        frame()
        frame()

        expect(game.runProgression.storePrdMisses).toBe(0)
        expect(JSON.parse(localData.get("progress")!).storePrdMisses).toBe(0)
        expect(reload().game.runProgression.storePrdMisses).toBe(0)
    })

    it("the last defeat with an invalid entry in the history records the run and starts the new one", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.playerLives = 1
        localData.set("progress", JSON.stringify(progress))
        const earlier = { floor: 4, finishedAt: 1, comp: [], augments: [] }
        localData.set("gamerecords", JSON.stringify([earlier, null]))
        const { game, frame } = createScene()
        game.loadRun()
        game.startRound()

        for (const unit of game.playerTeam.getChildren()) unit.active = false
        game.finishRound()
        frame()
        frame()

        const records = JSON.parse(localData.get("gamerecords")!) as Array<{ floor: number }>
        expect(records.map((record) => record.floor)).toEqual([earlier.floor, progress.floor])
        const { game: reloaded } = reload()
        expect(runState(reloaded).progress).toEqual({ floor: 1, gold: STARTING_PLAYER_GOLD, lives: STARTING_PLAYER_LIVES, claimed: [] })
        expect(runState(reloaded)).toEqual(runState(game))
    })

    it("a new game from the main menu keeps a finished run whose history was not copied yet", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.playerLives = 1
        localData.set("progress", JSON.stringify(progress))
        const { game, frame } = createScene()
        game.loadRun()
        game.startRound()
        failingKeys.add("gamerecords")

        for (const unit of game.playerTeam.getChildren()) unit.active = false
        game.finishRound()
        frame()
        frame()
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(true)
        expect(localData.has("gamerecords")).toBe(false)

        // after a page reload, the player picks New Game in the main menu
        failingKeys.clear()
        const next = createScene()
        next.game.runPersistence.recover()
        next.game.runPersistence.batch(() => {
            next.game.playerTeam.bench.save()
            next.game.playerTeam.store.shuffle()
            next.game.generateFirstCharacter()
            next.game.saveProgress()
        })

        expect((JSON.parse(localData.get("gamerecords")!) as Array<{ floor: number }>).map((record) => record.floor)).toEqual([progress.floor])
        expect(localData.has(RUN_JOURNAL_KEY)).toBe(false)
        expect(JSON.parse(localData.get("progress")!).floor).toBe(next.game.floor)
    })

    it("a run end that fails records nothing, and the retried end records the run once", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.playerLives = 1
        localData.set("progress", JSON.stringify(progress))
        const { game, frame } = createScene()
        game.loadRun()
        game.startRound()
        encounter.generateEncounter.mockImplementationOnce(() => {
            throw new Error("first floor failed")
        })

        for (const unit of game.playerTeam.getChildren()) unit.active = false
        game.finishRound()
        expect(() => frame()).toThrow("first floor failed")

        expect(localData.has("gamerecords")).toBe(false)
        const { game: retry, frame: retryFrame } = reload()
        expect(retry.playerLives).toBe(1)

        retry.startRound()
        for (const unit of retry.playerTeam.getChildren()) unit.active = false
        retry.finishRound()
        retryFrame()
        retryFrame()

        expect(JSON.parse(localData.get("gamerecords")!)).toHaveLength(1)
        expect(retry.playerLives).toBe(STARTING_PLAYER_LIVES)
    })
})

describe("saved augments with unusable data", () => {
    it("a known augment with invalid numbers keeps its own values and the floor is built", () => {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
        progress.enemyAugments[0].values = null
        progress.enemyAugments[0].descriptionValues = { boost: { value: {} } }
        localData.set("progress", JSON.stringify(progress))
        const { game, enemyTeam, frame } = createScene()

        game.loadRun()
        const [attacker] = Array.from(game.enemyTeam.augments) as Array<InstanceType<typeof AugmentsRegistry> & { values: { boost: number }; applyModifier(creature: object): void }>
        const monster = {
            attackDamage: 10, baseAttackDamage: 10,
            addStatValue(stat: "attackDamage", value: number) { this[stat] += value },
        }
        attacker.applyModifier(monster)

        expect(Number.isFinite(monster.attackDamage)).toBe(true)
        expect(monster.attackDamage).toBeGreaterThanOrEqual(10)
        expect(attacker.chosenFloor).toBe(progress.enemyAugments[0].chosenFloor)
        // the board, bench and backpack were loaded as saved, and the next floor is built
        expect(runState(game).board).toHaveLength(3)
        game.startRound()
        enemyTeam.wiped = true
        game.finishRound()
        frame()
        expect(game.floor).toBe(progress.floor + 1)
    })
})

describe("offers the player skipped", () => {
    it("expire when the floor is won: overlays are told and the old choices are refused", () => {
        loadFixtureSave()
        const { game, enemyTeam, frame } = createScene()
        game.loadRun()
        const augment = AugmentsRegistry.create("colossus")
        game.runProgression.offerAugments([augment])
        const { id } = game.runProgression.offerItemChoice(["deathblade"])
        const expired = vi.fn()
        EventBus.on("choice-offers-expired", expired)

        game.startRound()
        enemyTeam.wiped = true
        game.finishRound()
        frame()

        expect(expired).toHaveBeenCalled()
        expect(game.hasAugmentOffer()).toBe(false)
        expect(game.hasItemChoice()).toBe(false)
        expect(game.chooseAugment(augment)).toBe(false)
        expect(game.claimItemChoice("floor", id, "deathblade")).toBe(false)
    })

    it("the overlays drop an expired or refused offer instead of keeping it open", () => {
        const augmentModal = readFileSync(join(process.cwd(), "src/ui/AugmentModal/AugmentModal.tsx"), "utf8")
        const anvilModal = readFileSync(join(process.cwd(), "src/ui/ItemAnvilModal/ItemAnvilModal.tsx"), "utf8")

        for (const modal of [augmentModal, anvilModal]) {
            expect(modal).toContain('EventBus.on("choice-offers-expired", dropOffer)')
            expect(modal).toContain('EventBus.off("choice-offers-expired", dropOffer)')
            // unavailable during combat
            expect(modal).toContain("disabled={fighting}")
            expect(modal).toContain("open={open && !fighting}")
        }
        expect(augmentModal).toContain("if (!props.team.scene.hasAugmentOffer()) dropOffer()")
        expect(anvilModal).toContain("if (!props.game.hasItemChoice()) dropOffer()")
    })
})
