/**
 * Round cycle, progression and local saves through the real Game scene methods (`loadRun`,
 * `startRound`, `update`, `endRoundSoon`, `onFloorDefeated`, `onPlayerDefeated`, `gameOver`,
 * `saveProgress`) and the real PlayerTeam / Bench / CharacterStore, with Phaser, the registries
 * and the units replaced by test doubles. Local storage is an in-memory map that records every
 * write, so each test can count writes per key and compare what a reload would see.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import type { StoreItem } from "../../src/game/creature/character/CharacterStore"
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
    definition: vi.fn(),
}))
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: registry }))

const items = vi.hoisted(() => ({
    created: 0,
    has: (key: string) => key !== "removed-item",
    create: (key: string) => items.make(key),
    randomComponent: () => items.make("sword"),
    randomArtifact: () => items.make("radiantblade"),
    randomCompleted: () => items.make("deathblade"),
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
Object.assign((phaserGlobal as unknown as { Math: { RND: object } }).Math.RND, { pick: <T>(list: T[]) => list[0] })

await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Game } = await import("../../src/game/scenes/Game")
const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
const { ItemInventory } = await import("../../src/game/systems/Items/ItemInventory")
const { BattleTimer, defaultBattleTimerOptions } = await import("../../src/game/systems/BattleTimer")
const { CombatClock } = await import("../../src/game/systems/CombatClock")
const { FakeClock } = await import("../support/fakePhaser")
const { AugmentsRegistry } = await import("../../src/game/systems/Augment/AugmentsRegistry")
const { calculateFloorVictoryReward, calculateFloorVictoryExtraLives, calculateDefeatConsolationGold } = await import("../../src/game/creature/character/floorReward")
const { isBossFloor } = await import("../../src/game/tools/BossFloor")
const { STARTING_PLAYER_GOLD, STARTING_PLAYER_LIVES } = await import("../../src/game/systems/Run/RunProgression")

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

function writesOf(key: string, from = 0) {
    return writes.slice(from).filter(([written]) => written === key).length
}

function writesPerKey(from = 0) {
    const counts: Record<string, number> = {}
    for (const [key] of writes.slice(from)) counts[key] = (counts[key] ?? 0) + 1
    return counts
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
        shopkeeper: { onCharacterDragGlow: vi.fn(), hideCharacterCost: vi.fn() },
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
    /** One scene frame: due timers, then Game.update with the raw frame time. */
    const frame = (ms = FRAME_MS) => {
        ;(game.time as InstanceType<typeof FakeClock>).advance(ms * game.time.timeScale)
        game.update(0, ms)
    }

    return { game, team, enemyTeam, flushTweens, frame }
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
    items.created = 0
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => localData.get(key) ?? null,
        setItem: (key: string, value: string) => {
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
    let offers = 0
    registry.randomDefinition.mockImplementation(() => ({
        offerDto: (id: string, level: number): CharacterDto => ({
            id: `${id}-${++offers}`,
            name: "lizwan",
            level,
            boardX: 0,
            boardY: 0,
            abilityDescription: "",
            baseCritDamageMultiplier: 1,
            items: [],
        }),
    }))
    encounter.generateEncounter.mockImplementation(() => ({ monsters: [], isBoss: false }))
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    EventBus.removeAllListeners()
})

describe("loading a save written by version 1.13.2", () => {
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

        // the board positions and the bench items were fixed; progress and store were complete
        expect(writesPerKey()).toEqual({ characters: 1, bench: 1 })
        // the repaired board is the loaded board, not a half-built one
        const board = JSON.parse(localData.get("characters")!) as CharacterDto[]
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

    it("after a purchase", () => {
        const { game } = loaded()
        const offer = game.playerTeam.store.items.find((item) => !item.sold)!
        const gold = game.playerGold

        expect(game.playerTeam.store.buy(offer)).toBe(true)
        const after = runState(game)

        expect(after.progress.gold).toBe(gold - offer.cost)
        expect(runState(reload().game)).toEqual(after)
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

        game.playerTeam.store.buy(offer)
        flushTweens()
        const after = runState(game)

        expect(copies()).toHaveLength(1)
        expect(copies()[0].level).toBe(offer.character.level + 1)
        expect(runState(reload().game)).toEqual(after)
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
        expect(JSON.parse(localData.get("progress")!)).toEqual(JSON.parse(fixture("progress")))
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
    function started(options: { floor?: number; lives?: number } = {}) {
        loadFixtureSave()
        const progress = JSON.parse(fixture("progress"))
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
        expect(JSON.parse(localData.get("gamerecords")!)).toHaveLength(1)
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

        expect(game.claimItemChoice(key)).toBe(true)
        expect(game.claimItemChoice(key)).toBe(false)
        expect(game.claimItemChoice("sword")).toBe(false)

        expect(game.inventory.serialize()).toHaveLength(backpack + 1)
        expect(writesOf("progress", from)).toBe(1)
        expect(runState(reload().game).progress.claimed).toEqual([floor])
        // the claimed floor does not offer the choice again
        game.handleArtifactsFloor()
        expect(offers).toHaveLength(1)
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
        expect(team.store.buy(offer)).toBe(false)
        expect(team.store.shuffle(false)).toBe(false)
        expect(team.store.sell(unit as never)).toBe(false)
        expect(team.bench.sell("bench-grok")).toBe(false)
        expect(team.benchCharacter(unit as never)).toBe(false)
        expect(team.bench.summon("bench-grok")).toBe(false)
        expect(team.canBench(unit as never)).toBe(false)
        expect(game.canRearrangeItems()).toBe(false)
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
})
