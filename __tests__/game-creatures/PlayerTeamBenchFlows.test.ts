import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import type { StoreItem } from "../../src/game/creature/character/CharacterStore"
import { BoardGeometry, cellToCenter, playerCellOrder, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { calculateMaxCharactersInBoard } from "../../src/game/creature/character/boardLimit"
import { RNG } from "../../src/game/tools/RNG"
import { PAID_REROLL_COST } from "../../src/game/creature/character/StoreReroll"
import { groupsOf } from "../../src/game/creature/character/CharacterSelection"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import { readConfiguration, towerArena } from "../../src/game/systems/Run/RunConfiguration"
import { StorePurchaseAnimation } from "../../src/game/ui/Preparation/StorePurchaseAnimation"

vi.mock("../../src/game/ui/Preparation/PreparationCharacterSprite", () => ({
    PreparationCharacterSprite: class { scaleX = 1; walk() {} destroy() {} },
}))

// Exercises the real PlayerTeam / Bench / CharacterStore flows that move units and items,
// with Phaser replaced by a minimal Group and plain fake units.

vi.mock("phaser", () => ({ Events: { EventEmitter } }))
vi.mock("../../src/game/tools/DamageChart", () => ({ DamageChart: class {} }))
vi.mock("../../src/game/systems/Traits/TraitsRegistry", () => ({ TraitsRegistry: { compTraits: () => [] } }))

const registry = vi.hoisted(() => ({ load: vi.fn(), create: vi.fn(), random: vi.fn(), definition: vi.fn(), randomDefinition: vi.fn(), getAllRegistered: vi.fn() }))
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: registry }))

type Fake = ReturnType<typeof makeUnit>

class FakeGroup {
    scene: unknown
    children: Fake[] = []
    constructor(scene: unknown) {
        this.scene = scene
    }
    add(child: Fake) {
        if (!this.children.includes(child)) this.children.push(child)
        child.groups.add(this)
        return this
    }
    remove(child: Fake) {
        this.children = this.children.filter((candidate) => candidate !== child)
        child.groups.delete(this)
        return this
    }
    contains(child: Fake) {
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
        this.children = []
        return this
    }
}

;(globalThis as unknown as { Phaser: unknown }).Phaser = { GameObjects: { Group: FakeGroup } }

const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
const { CharacterStore } = await import("../../src/game/creature/character/CharacterStore")

const geometry: BoardGeometry = { left: 0, top: 0, cellW: 10, cellH: 10, cols: 5, rows: 6, allowedRowStart: 3 }
const cells = playerCellOrder(geometry)

interface FakeItem {
    key: string
    temporarySource?: string
    user?: unknown
    sprite: { destroy: ReturnType<typeof vi.fn> }
}

function item(key: string, temporarySource?: string): FakeItem {
    return { key, temporarySource, sprite: { destroy: vi.fn() } }
}

function makeScene() {
    const storage = new Map<string, string>()
    const bag: FakeItem[] = []
    const tweenQueue: Array<{ onComplete?: () => void }> = []
    const scene = {
        audioDirector: { play: vi.fn(), level: vi.fn(), commerce: { report: vi.fn() } },
        tweenQueue,
        tweens: { add: vi.fn((config: { onComplete?: () => void }) => void tweenQueue.push(config)) },
        input: { setDraggable: vi.fn() },
        state: "idle" as "idle" | "fighting",
        isHydratingSavedRun: false,
        max_bench_size: Infinity,
        playerGold: 100,
        runProgression: { storePrdMisses: 0 },
        team: undefined as unknown as InstanceType<typeof PlayerTeam>,
        get max_characters_in_board() {
            return scene.team.getMaxBoardCharacters()
        },
        grid: { geometry: () => geometry, updateCharacterCount: vi.fn() },
        add: { existing: vi.fn() },
        bag,
        availableItems: {
            add: vi.fn((entry: FakeItem) => void bag.push(entry)),
            delete: vi.fn((entry: FakeItem) => {
                const index = bag.indexOf(entry)
                if (index >= 0) bag.splice(index, 1)
            }),
        },
        changePlayerGold: vi.fn((gold: number) => void (scene.playerGold = gold)),
        savePlayerCharacters: vi.fn((dtos: CharacterDto[]) => void storage.set("characters", JSON.stringify(dtos))),
        // Mirrors Game.saveProgress: the backpack is persisted as `availableItems` keys.
        saveProgress: vi.fn(() => void storage.set("progress", JSON.stringify({ availableItems: bag.map((entry) => entry.key) }))),
        storage,
    }
    return scene
}

/** Runs queued tweens (and the ones they queue) to completion. */
function flushTweens(scene: Scene) {
    while (scene.tweenQueue.length > 0) scene.tweenQueue.shift()!.onComplete?.()
}

/** What a reload would see: board DTOs, bench DTOs and backpack keys. */
function persisted(scene: Scene) {
    return {
        board: JSON.parse(scene.storage.get("characters") ?? "[]") as CharacterDto[],
        bench: JSON.parse(localData.get("bench") ?? "[]") as CharacterDto[],
        bag: (JSON.parse(scene.storage.get("progress") ?? "{}").availableItems ?? []) as string[],
    }
}

function persistedItemCount(scene: Scene, key: string) {
    const state = persisted(scene)
    const onUnits = [...state.board, ...state.bench].flatMap((dto) => dto.items).filter((entry) => entry === key).length
    return onUnits + state.bag.filter((entry) => entry === key).length
}

type Scene = ReturnType<typeof makeScene>

function makeUnit(scene: Scene, options: { id: string; name?: string; level?: number; cell?: number; items?: FakeItem[] }) {
    const position = options.cell === undefined ? { x: 0, y: 0 } : cellToCenter(geometry, cells[options.cell])
    const unit = {
        id: options.id,
        name: options.name ?? options.id,
        level: options.level ?? 1,
        boardX: position.x,
        boardY: position.y,
        x: position.x,
        y: position.y,
        active: true,
        merging: false,
        scale: 1,
        levelUp() {
            unit.level += 1
        },
        failOnReset: false,
        scene: scene as Scene | undefined,
        team: undefined as unknown,
        items: new Set<FakeItem>(options.items ?? []),
        groups: new Set<FakeGroup>(),
        body: { reset: vi.fn(), enable: true },
        setPosition(x: number, y: number) {
            unit.x = x
            unit.y = y
            return unit
        },
        reset() {
            if (unit.failOnReset) throw new Error("reset failed")
            if (unit.boardX && unit.boardY) unit.setPosition(unit.boardX, unit.boardY)
        },
        refreshStats: vi.fn(),
        onPlacementChange: vi.fn(),
        cancelPendingDrag: vi.fn(),
        resetMouseEvents: vi.fn(),
        disableInteractive: vi.fn(),
        setInteractive: vi.fn(),
        getDto(): CharacterDto {
            return {
                id: unit.id,
                name: unit.name,
                level: unit.level,
                boardX: unit.boardX,
                boardY: unit.boardY,
                abilityDescription: "",
                baseCritDamageMultiplier: 1,
                items: Array.from(unit.items)
                    .filter((entry) => !entry.temporarySource)
                    .map((entry) => entry.key),
            }
        },
        unequipItem(entry: FakeItem) {
            unit.items.delete(entry)
            entry.user = undefined
            if (!entry.temporarySource) scene.availableItems.add(entry)
        },
        discard() {
            if (!unit.scene) return
            unit.items.forEach((entry) => entry.sprite.destroy(true))
            unit.items.clear()
            unit.destroy()
        },
        destroy() {
            unit.groups.forEach((group) => group.remove(unit))
            unit.scene = undefined
        },
    }
    unit.items.forEach((entry) => (entry.user = unit))
    return unit
}

function setup(offers: StoreItem[] = [{ character: dtoFor("offer", "offered"), cost: 1, sold: false }]) {
    const scene = makeScene()
    // A saved store keeps CharacterStore from shuffling through the registry.
    storage().setItem("store", JSON.stringify(offers))
    const team = new PlayerTeam(scene as never, true)
    scene.team = team
    // the scene loads the saved bench and store when it loads the run
    team.bench.load()
    team.store.load()
    return { scene, team }
}

function dtoFor(id: string, name = id, level = 1): CharacterDto {
    return { id, name, level, boardX: 0, boardY: 0, abilityDescription: "", baseCritDamageMultiplier: 1, items: [] }
}

const localData = new Map<string, string>()
function storage() {
    return {
        getItem: (key: string) => localData.get(key) ?? null,
        setItem: (key: string, value: string) => void localData.set(key, value),
    }
}

function addToBoard(team: InstanceType<typeof PlayerTeam>, unit: Fake) {
    team.add(unit as never)
    return unit
}

function savedBoard(scene: Scene) {
    return JSON.parse(scene.storage.get("characters") ?? "[]") as CharacterDto[]
}

beforeEach(() => {
    localData.clear()
    vi.stubGlobal("localStorage", storage())
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    registry.load.mockReset()
    registry.create.mockReset()
    registry.random.mockReset()
    registry.definition.mockReset()
    registry.randomDefinition.mockReset()
    registry.getAllRegistered.mockReset()
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe("benching a board unit", () => {
    it("returns each permanent item to the backpack once and stores an item-free DTO", () => {
        const { scene, team } = setup()
        const sword = item("sword")
        const bow = item("bow")
        const stolen = item("stolen", "thiefsgloves")
        const unit = addToBoard(team, makeUnit(scene, { id: "u", cell: 0, items: [sword, bow, stolen] }))

        expect(team.benchCharacter(unit as never)).toBe(true)
        expect(scene.audioDirector.commerce.report.mock.calls).toEqual([["reserve"]])

        expect(scene.bag).toEqual([sword, bow])
        expect(team.contains(unit as never)).toBe(false)
        expect(team.bench.getCharacter("u")).toMatchObject({ items: [], boardX: 0, boardY: 0 })
        expect(savedBoard(scene).map((dto) => dto.id)).not.toContain("u")
    })

    it("changes nothing outside idle", () => {
        const { scene, team } = setup()
        const sword = item("sword")
        const unit = addToBoard(team, makeUnit(scene, { id: "u", cell: 0, items: [sword] }))
        scene.state = "fighting"

        expect(team.benchCharacter(unit as never)).toBe(false)
        expect(team.contains(unit as never)).toBe(true)
        expect(unit.items.has(sword)).toBe(true)
        expect(scene.bag).toEqual([])
        expect(team.bench.characters).toEqual([])
    })
})

describe("entering from the bench onto an occupied cell", () => {
    function swapSetup() {
        const { scene, team } = setup()
        const sword = item("sword")
        const occupant = addToBoard(team, makeUnit(scene, { id: "occupant", cell: 0, items: [sword] }))
        team.bench.characters = [dtoFor("incoming")]
        const ghost = makeUnit(scene, { id: "incoming" })
        const target = cellToCenter(geometry, cells[0])
        return { scene, team, sword, occupant, ghost, target }
    }

    it("swaps as one operation on success", () => {
        const { scene, team, sword, occupant, ghost, target } = swapSetup()

        expect(team.enterFromBench(ghost as never, target, occupant as never)).toBe(true)

        expect(team.getChildren().map((unit) => unit.id)).toEqual(["incoming"])
        expect(worldToCell(geometry, ghost.boardX, ghost.boardY)).toEqual(cells[0])
        expect(team.bench.characters.map((dto) => dto.id)).toEqual(["occupant"])
        expect(team.bench.getCharacter("occupant")?.items).toEqual([])
        expect(scene.bag).toEqual([sword])
        expect(savedBoard(scene).map((dto) => dto.id)).toEqual(["incoming"])

        // A reload right after the swap finds the occupant's item exactly once (in the backpack).
        const reloaded = persisted(scene)
        expect(reloaded.bag).toEqual(["sword"])
        expect(persistedItemCount(scene, "sword")).toBe(1)
    })

    it("restores the occupant even when every add call fails", () => {
        const { scene, team, sword, occupant, ghost, target } = swapSetup()
        const saved = persisted(scene)
        vi.spyOn(team, "add").mockImplementation(() => {
            throw new Error("add always fails")
        })

        expect(team.enterFromBench(ghost as never, target, occupant as never)).toBe(false)

        expect(team.getChildren().map((unit) => unit.id)).toEqual(["occupant"])
        expect(worldToCell(geometry, occupant.boardX, occupant.boardY)).toEqual(cells[0])
        expect(occupant.items.has(sword)).toBe(true)
        expect(scene.bag).toEqual([])
        expect(ghost.scene).toBeUndefined()
        expect(team.bench.characters.map((dto) => dto.id)).toEqual(["incoming"])
        expect(persisted(scene).board.map((dto) => dto.id)).toEqual(saved.board.map((dto) => dto.id))
        expect(persistedItemCount(scene, "sword")).toBe(1)
    })

    it("restores the occupant with its equipment and keeps the bench untouched when joining fails", () => {
        const { scene, team, sword, occupant, ghost, target } = swapSetup()
        ghost.failOnReset = true

        expect(team.enterFromBench(ghost as never, target, occupant as never)).toBe(false)

        expect(team.getChildren().map((unit) => unit.id)).toEqual(["occupant"])
        expect(worldToCell(geometry, occupant.boardX, occupant.boardY)).toEqual(cells[0])
        expect(occupant.items.has(sword)).toBe(true)
        expect(scene.bag).toEqual([])
        expect(team.bench.characters.map((dto) => dto.id)).toEqual(["incoming"])
        expect(ghost.scene).toBeUndefined()
        expect(savedBoard(scene).map((dto) => dto.id)).toEqual(["occupant"])
    })

    it("knows when replacing the top unit lowers the board limit", () => {
        const { scene, team } = setup()
        const top = addToBoard(team, makeUnit(scene, { id: "top", level: 3, cell: 0 }))
        addToBoard(team, makeUnit(scene, { id: "low", level: 1, cell: 1 }))
        const incoming = makeUnit(scene, { id: "incoming", level: 1 })

        expect(team.maxBoardWith({ adding: incoming as never, removing: top as never })).toBe(calculateMaxCharactersInBoard(1))
        expect(team.maxBoardWith({ adding: incoming as never })).toBe(calculateMaxCharactersInBoard(3))
    })

    it.each(arenas)("$id: refuses selling, storing or replacing the only unit supporting the formation", ({ id }) => {
        const { scene, team } = setup()
        Object.assign(scene, { arena: { definition: towerArena(readConfiguration({ arenaSizeId: id }).value) } })
        const top = addToBoard(team, makeUnit(scene, { id: "top", level: 3, cell: 0, items: [item("bow")] }))
        const limit = team.getMaxBoardCharacters()
        for (let i = 1; i < limit; i++) addToBoard(team, makeUnit(scene, { id: `low${i}`, cell: i }))
        team.bench.add(dtoFor("incoming"))
        const before = persisted(scene)
        expect(team.store.sell(top as never)).toBe(false)
        expect(team.benchCharacter(top as never)).toBe(false)
        expect(team.enterFromBench(makeUnit(scene, { id: "incoming" }) as never, { x: top.boardX, y: top.boardY }, top as never)).toBe(false)
        expect(persisted(scene)).toEqual(before)
        expect(scene.changePlayerGold).not.toHaveBeenCalled()
        expect(scene.bag).toEqual([])
    })
})

describe("ending a drag that started in the bench", () => {
    function ghostSetup() {
        const { scene, team } = setup()
        const sword = item("sword")
        const occupant = addToBoard(team, makeUnit(scene, { id: "occupant", cell: 0, items: [sword] }))
        team.bench.characters = [dtoFor("incoming")]
        team.bench.save()
        scene.saveProgress()
        const ghost = makeUnit(scene, { id: "incoming" })
        const occupiedCell = { plan: { kind: "benchOccupant" as const, cell: cells[0] }, occupant: occupant as never }
        const before = { gold: scene.playerGold, ...persisted(scene) }
        return { scene, team, sword, occupant, ghost, occupiedCell, before }
    }

    const cellCenter = (cell: (typeof cells)[number]) => cellToCenter(geometry, cell)

    it("a cancel over the merchant sells nothing: gold, bench and board stay as persisted", () => {
        const { scene, team, ghost, before } = ghostSetup()
        const plan = vi.fn()

        const outcome = team.settleBenchGhost("incoming", { cancelled: true, overShopkeeper: () => true, plan, cellCenter })

        expect(outcome).toBe("cancelled")
        expect(plan).not.toHaveBeenCalled()
        expect(scene.playerGold).toBe(before.gold)
        expect(persisted(scene)).toEqual({ board: before.board, bench: before.bench, bag: before.bag })
        expect(ghost.scene).toBe(scene)
    })

    it("a cancel over an occupied cell neither enters nor swaps", () => {
        const { scene, team, sword, occupant, ghost, occupiedCell, before } = ghostSetup()

        const outcome = team.settleBenchGhost("incoming", {
            cancelled: true,
            overShopkeeper: () => false,
            plan: () => occupiedCell,
            cellCenter,
        })

        expect(outcome).toBe("cancelled")
        expect(team.getChildren().map((unit) => unit.id)).toEqual(["occupant"])
        expect(occupant.items.has(sword)).toBe(true)
        expect(scene.playerGold).toBe(before.gold)
        expect(persisted(scene)).toEqual({ board: before.board, bench: before.bench, bag: before.bag })
        expect(ghost.scene).toBe(scene)
    })

    it("a voluntary release still sells over the merchant and swaps over an occupied cell", () => {
        const selling = ghostSetup()
        expect(selling.team.settleBenchGhost("incoming", { cancelled: false, overShopkeeper: () => true, plan: vi.fn(), cellCenter })).toBe("sold")
        expect(selling.scene.playerGold).toBeGreaterThan(selling.before.gold)
        expect(selling.scene.audioDirector.commerce.report.mock.calls).toEqual([["sell"]])
        expect(persisted(selling.scene).bench).toEqual([])

        const swapping = ghostSetup()
        registry.load.mockReturnValueOnce(swapping.ghost)
        expect(
            swapping.team.settleBenchGhost("incoming", {
                cancelled: false,
                overShopkeeper: () => false,
                plan: () => swapping.occupiedCell,
                cellCenter,
            }),
        ).toBe("entered")
        expect(swapping.team.getChildren().map((unit) => unit.id)).toEqual(["incoming"])
        expect(swapping.scene.audioDirector.commerce.report.mock.calls.map(([cue]) => cue)).toEqual(["deploy"])
    })
})

describe("cancelling drags when combat starts", () => {
    it("cancels the pending drag of every board unit", () => {
        const { scene, team } = setup()
        const units = [addToBoard(team, makeUnit(scene, { id: "a", cell: 0 })), addToBoard(team, makeUnit(scene, { id: "b", cell: 1 }))]

        team.cancelDrags()

        for (const unit of units) expect(unit.cancelPendingDrag).toHaveBeenCalledOnce()
    })
})

describe("sell, rebuy and automatic merge", () => {
    it("merges with a full board, rolling back the first donor if the second one fails to load", () => {
        const { scene, team } = setup()
        const keeper = addToBoard(team, makeUnit(scene, { id: "keeper", name: "dracula", cell: 0 }))
        const limit = team.getMaxBoardCharacters()
        for (let i = 1; i < limit; i++) addToBoard(team, makeUnit(scene, { id: `other${i}`, cell: i }))
        const load = (dto: CharacterDto) => makeUnit(scene, { id: dto.id, name: dto.name, level: dto.level })
        registry.load.mockImplementationOnce(load).mockImplementationOnce(() => {
            throw Error("failed donor")
        })
        team.bench.add(dtoFor("a", "dracula"))
        team.bench.add(dtoFor("b", "dracula"))
        expect(team.getChildren()).toHaveLength(limit)
        expect(team.bench.characters.map((c) => c.id)).toEqual(["a", "b"])
        team.bench.remove("b")
        registry.load.mockImplementation(load)
        team.bench.add(dtoFor("b", "dracula"))
        flushTweens(scene)
        expect(keeper.level).toBe(2)
        expect(team.getChildren()).toHaveLength(limit)
        expect(team.bench.characters).toEqual([])
    })

    it("ends with one leveled unit on a unique allowed cell, donors gone and the result persisted", () => {
        const offers: StoreItem[] = [
            { character: dtoFor("copy-a", "dracula"), cost: 1, sold: false },
            { character: dtoFor("copy-b", "dracula"), cost: 1, sold: false },
        ]
        const { scene, team } = setup(offers)
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, { id: dto.id, name: dto.name, level: dto.level }))
        const sword = item("sword")
        const first = addToBoard(team, makeUnit(scene, { id: "first", name: "dracula", cell: 0 }))
        const sold = addToBoard(team, makeUnit(scene, { id: "sold", name: "dracula", cell: 1, items: [sword] }))

        // Sell one copy: its item returns to the backpack once.
        team.store.sell(sold as never)
        expect(team.contains(sold as never)).toBe(false)
        expect(scene.bag).toEqual([sword])

        // Rebuy a copy: place it on the chosen cell.
        expect(team.getMaxBoardCharacters()).toBeGreaterThan(team.countActive())
        team.store.buy(team.store.items[0].character.id, { kind: "board", cell: cells[1] })
        expect(team.getChildren().map((unit) => unit.id)).toEqual(["first", "copy-a"])

        // Buying the third copy summons it and starts the merge animation.
        team.store.buy(team.store.items[1].character.id, { kind: "board", cell: cells[2] })
        expect(scene.audioDirector.commerce.report.mock.calls.map(([cue]) => cue)).toEqual(["sell","buyBoard","buyBoard"])
        expect(scene.audioDirector.play).not.toHaveBeenCalled()
        flushTweens(scene)
        expect(scene.audioDirector.play.mock.calls.map(([cue]) => cue)).toEqual(["fusion"])

        const units = team.getChildren()
        expect(units).toHaveLength(1)
        const [keeper] = units
        expect(keeper.level).toBeGreaterThan(1)
        expect(keeper.merging).toBe(false)
        const keeperCell = worldToCell(geometry, keeper.boardX, keeper.boardY)
        expect(keeperCell && cells.some((cell) => cell.col === keeperCell.col && cell.row === keeperCell.row)).toBe(true)

        const donors = [first, ...registry.load.mock.results.map((result) => result.value as Fake)].filter((unit) => unit !== (keeper as unknown))
        expect(donors).toHaveLength(2)
        for (const donor of donors) {
            expect(team.contains(donor as never)).toBe(false)
            expect(donor.scene).toBeUndefined()
        }

        const state = persisted(scene)
        expect(state.board).toHaveLength(1)
        expect(state.board[0]).toMatchObject({ id: keeper.id, level: keeper.level })
        expect(state.bench).toEqual([])
        expect(persistedItemCount(scene, "sword")).toBe(1)
    })
})

describe("buying from the store", () => {
    it('resolves each click against current positions and charges once per offer', () => {
        const { scene, team } = setup(['a','b'].map(id=>({character:dtoFor(id,'offered'),cost:1,sold:false})))
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, dto))
        scene.playerGold = 2
        expect(team.store.buyAutomatic('a',1)).toEqual({reason:'stale'})
        for (const [i,id] of ['a','b'].entries()) {
            expect(team.store.buyAutomatic(id,i)).toMatchObject({unit:{id},merge:false})
            const {x,y} = cellToCenter(geometry,cells[i])
            expect(team.getById(id)).toMatchObject({boardX:x,boardY:y})
            expect(team.store.buyAutomatic(id,i)).toEqual({reason:'stale'})
        }
        expect(scene.audioDirector.commerce.report.mock.calls.map(([cue]) => cue)).toEqual(["buy","buy"])
        expect(scene.playerGold).toBe(0)
        expect(scene.changePlayerGold).toHaveBeenCalledTimes(2)
    })

    it('refuses invalid purchases then delivers directly to the reserve at capacity', () => {
        const { scene, team } = fullBoard()
        scene.playerGold = 0
        expect(team.store.buyAutomatic('offer',0)).toHaveProperty('reason')
        scene.playerGold = team.store.items[0].cost
        scene.max_bench_size = 0
        expect(team.store.buyAutomatic('offer',0)).toHaveProperty('reason')
        scene.max_bench_size = Infinity
        scene.state = 'fighting'
        expect(team.store.buyAutomatic('offer',0)).toHaveProperty('reason')
        scene.state = 'idle'
        expect(scene.changePlayerGold).not.toHaveBeenCalled()
        expect(team.store.buyAutomatic('offer',0)).toMatchObject({unit:undefined,merge:false})
        expect(team.bench.getCharacter('offer')).toBeDefined()
        expect(scene.changePlayerGold).toHaveBeenCalledExactlyOnceWith(0)
        expect(registry.load).not.toHaveBeenCalled()
    })
    function fullBoard() {
        const { scene, team } = setup()
        for (let i = 0; i < team.getMaxBoardCharacters(); i++) addToBoard(team, makeUnit(scene, { id: `unit-${i}`, cell: i }))
        return { scene, team, request: { kind: "board" as const, cell: cells[cells.length - 1] } }
    }

    it.each(["board","bench","interrupt"])("separates receipt and arrival for %s", mode => {
        vi.useFakeTimers()
        try {
            const {scene, team} = mode === "board" ? setup() : fullBoard()
            registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, dto))
            const receipt = team.store.buyAutomatic("offer", 0)
            if ("reason" in receipt) throw Error(receipt.reason)
            if (receipt.unit) Object.assign(receipt.unit, {setPurchaseVisible:vi.fn()})
            const hud = {layout:{offers:[{x:0,w:10,foot:5,size:1}],origin:{x:0,y:0},zoom:1,tavern:{x:1,y:1}},
                root:{add:vi.fn()},indicate:vi.fn(),showReserveHint:vi.fn(),refresh:vi.fn()}
            const world = {audioDirector:scene.audioDirector, tweens:{add:({duration,onComplete}:{duration:number;onComplete:()=>void})=>{
                setTimeout(onComplete,duration)
                return {}
            }}}
            const animation = new StorePurchaseAnimation(world as never, hud as never)
            animation.play(0,"offered",receipt)
            vi.advanceTimersByTime(mode === "board" ? 324 : 499)
            expect(scene.audioDirector.play).not.toHaveBeenCalled()
            if (mode === "interrupt") animation.cancel()
            vi.advanceTimersByTime(1)
            expect(scene.audioDirector.play.mock.calls.map(([cue])=>cue)).toEqual(
                mode === "interrupt" ? [] : [mode === "board" ? "landHero" : "landWood"])
            expect(scene.audioDirector.commerce.report.mock.calls).toEqual([["buy"]])
        } finally { vi.useRealTimers() }
    })

    it("checks the displayed limit before a higher level recruit can raise it", () => {
        const { scene, team, request } = fullBoard()
        const offer = team.store.items[0]
        offer.character.level = team.getHighestLevelChar() + 1
        offer.cost = team.store.getCost(offer.character.level)
        scene.playerGold = offer.cost
        const before = savedBoard(scene)
        const random = vi.spyOn(RNG, "uuid")
        expect(team.store.plan("offer", request)?.destination.kind).toBe("bench")
        expect(scene.audioDirector.commerce.report).not.toHaveBeenCalled()
        expect(random).not.toHaveBeenCalled()
        expect(scene.changePlayerGold).not.toHaveBeenCalled()
        expect(team.bench.characters).toEqual([])
        expect(team.store.buy("offer", request)).toBe(true)
        expect(scene.audioDirector.commerce.report.mock.calls).toEqual([["buyBench", undefined]])
        expect(team.store.buy("offer", request)).toBe(false)
        expect(scene.changePlayerGold).toHaveBeenCalledExactlyOnceWith(0)
        expect(savedBoard(scene)).toEqual(before)
        expect(persisted(scene).bench).toMatchObject([{ id: "offer", boardX: 0, boardY: 0, items: [] }])
        expect(registry.load).not.toHaveBeenCalled()
    })

    it("never routes an invalid cell, failed transaction or unavailable offer to the reserve", () => {
        const { scene, team, request } = fullBoard()
        for (const cell of [cells[0], { col: -1, row: 0 }, { col: 0, row: 0 }, { ...request.cell, col: 0.1 }, { ...request.cell, col: geometry.cols }]) {
            expect(team.store.buy("offer", { kind: "board", cell })).toBe(false)
        }
        scene.playerGold = 0
        expect(team.store.buy("offer", request)).toBe(false)
        scene.playerGold = team.store.items[0].cost
        scene.max_bench_size = 0
        expect(team.store.buy("offer", request)).toBe(false)
        scene.max_bench_size = 1
        scene.state = "fighting"
        expect(team.store.buy("offer", request)).toBe(false)
        scene.state = "idle"
        vi.spyOn(team.bench, "add").mockImplementationOnce((dto) => {
            team.bench.characters.push(dto)
            return false
        })
        expect(team.store.buy("offer", request)).toBe(false)
        expect(team.store.items[0].sold).toBe(false)
        expect(team.bench.characters).toEqual([])
        expect(scene.changePlayerGold).not.toHaveBeenCalled()
    })

    it.each(['click','drag'])("keeps a chain merge in a full reserve even when it would raise capacity (%s)", gesture => {
        const { scene, team, request } = fullBoard()
        vi.spyOn(RNG, "uuid").mockReturnValueOnce("next").mockReturnValueOnce("final")
        registry.definition.mockReturnValue({ offerDto: (id: string, level: number) => dtoFor(id, "offered", level) })
        team.bench.characters = [1, 1, 2, 2].map((level, i) => dtoFor(`copy-${i}`, "offered", level))
        scene.max_bench_size = team.bench.characters.length
        if (gesture === 'click') expect(team.store.buyAutomatic('offer',0)).toMatchObject({id:'final',merge:true,unit:undefined})
        else expect(team.store.buy("offer", request)).toBe(true)
        expect(team.bench.characters).toMatchObject([{ id: "final", level: 3 }])
        expect(scene.audioDirector.play.mock.calls).toEqual(gesture === "click" ? [] : [["fusion"]])
        expect(scene.audioDirector.commerce.report.mock.calls).toEqual(gesture === "click" ? [["buy"]] : [["buyBench", undefined]])
        expect(registry.load).not.toHaveBeenCalled()
    })

    it.each(['click','drag'])("preserves a field keeper on a redirected merge (%s)", gesture => {
        const { scene, team, request } = fullBoard()
        const keeper = team.getChildren()[0]
        const { boardX, boardY, level } = keeper
        team.store.items[0].character.name = keeper.name
        team.bench.characters = [dtoFor("copy", keeper.name)]
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, dto))
        if (gesture === 'click') {
            const receipt = team.store.buyAutomatic('offer',0)
            expect('keeper' in receipt && receipt.keeper).toBe(keeper)
        } else expect(team.store.buy("offer", request)).toBe(true)
        flushTweens(scene)
        expect(keeper).toMatchObject({ boardX, boardY, level: level + 1 })
        expect(team.bench.characters).toEqual([])
    })

    it("places only the final identity after successive reserve triplets", () => {
        const { scene, team } = setup()
        const { store, bench } = team
        vi.spyOn(RNG, "uuid").mockReturnValueOnce("intermediate").mockReturnValueOnce("final")
        registry.definition.mockReturnValue({ offerDto: (id: string, level: number) => dtoFor(id, "offered", level) })
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, dto))
        bench.characters = [1, 1, 2, 2].map((level, i) => dtoFor(`copy-${i}`, "offered", level))
        const cell = cells[cells.length - 1]
        const gold = scene.playerGold
        expect(store.buy("offer", { kind: "board", cell })).toBe(true)
        expect(registry.load).toHaveBeenCalledOnce()
        expect(bench.characters).toEqual([])
        const result = team.getById("final")!
        expect(result.level).toBe(3)
        expect(worldToCell(geometry, result.boardX, result.boardY)).toEqual(cell)
        expect(scene.playerGold).toBe(gold - store.items[0].cost)
        expect(persisted(scene).board).toMatchObject([{ id: "final", level: 3 }])
    })
    it.each(cells)("places a bench-only evolution exactly at $col,$row", (cell) => {
        const { scene, team } = setup()
        const { store, bench } = team
        vi.spyOn(RNG, "uuid").mockReturnValue("evolved")
        registry.definition.mockReturnValue({ offerDto: (id: string, l: number) => dtoFor(id, "offered", l) })
        registry.load.mockImplementation((d: CharacterDto) => makeUnit(scene, d))
        bench.characters = [dtoFor("one", "offered"), dtoFor("two", "offered")]
        const gold = scene.playerGold
        expect(store.buy("offer", { kind: "board", cell })).toBe(true)
        expect(bench.characters).toEqual([])
        const unit = team.getById("evolved")!
        expect(unit.level).toBe(2)
        expect(worldToCell(geometry, unit.boardX, unit.boardY)).toEqual(cell)
        expect(store.buy("offer", { kind: "bench" })).toBe(false)
        expect(scene.playerGold).toBe(gold - store.items[0].cost)
    })
    it("keeps distinct offers separate and reserves even with free cells", () => {
        const { team, scene } = setup(["X", "Y"].map((id) => ({ character: dtoFor(id, "same"), cost: 1, sold: false })))
        const { store, bench } = team
        scene.playerGold = 0
        expect(store.buy("Y", { kind: "bench" })).toBe(false)
        expect(store.shuffle(false)).toBe(false)
        scene.playerGold = store.items[1].cost
        expect(store.buy("replaced", { kind: "bench" })).toBe(false)
        expect(store.buy("Y", { kind: "bench" })).toBe(true)
        expect(bench.characters.map((d) => d.id)).toEqual(["Y"])
        expect(store.items.map((o) => o.sold)).toEqual([false, true])
        expect(registry.load).not.toHaveBeenCalled()
    })
    it("rejects occupied, enemy and missing cells and rolls back failed entry", () => {
        const { team, scene } = setup()
        addToBoard(team, makeUnit(scene, { id: "kept", cell: 0 }))
        const gold = scene.playerGold
        for (const cell of [cells[0], { col: 0, row: 0 }, { col: geometry.cols, row: geometry.rows - 1 }])
            expect(team.store.buy("offer", { kind: "board", cell })).toBe(false)
        expect(registry.load).not.toHaveBeenCalled()
        registry.load
            .mockImplementationOnce(() => {
                throw Error("hydration")
            })
            .mockImplementationOnce(() => makeUnit(scene, { id: "offer" }))
        vi.spyOn(team, "placeCharacter").mockReturnValueOnce(false)
        for (let n = 0; n < 2; n++) {
            expect(team.store.buy("offer", { kind: "board", cell: cells[2] })).toBe(false)
            expect(team.getChildren().map((u) => u.id)).toEqual(["kept"])
            expect(team.bench.characters).toEqual([])
            expect(scene.playerGold).toBe(gold)
            expect(team.store.items[0].sold).toBe(false)
        }
    })
    it("rerolls once at exact cost, preserving the order of draws and free rolls", () => {
        const { team, scene } = setup()
        const calls: string[] = []
        registry.randomDefinition.mockImplementation(() => {
            calls.push("name")
            return { offerDto: dtoFor }
        })
        vi.spyOn(RNG, "uuid").mockImplementation(() => {
            calls.push("id")
            return String(calls.length)
        })
        vi.spyOn(RNG, "characterLevel").mockImplementation(() => {
            calls.push("level")
            return 1
        })
        scene.playerGold = PAID_REROLL_COST
        expect(team.store.shuffle(false)).toBe(true)
        expect(scene.playerGold).toBe(0)
        expect(team.store.shuffle(false)).toBe(false)
        expect(calls).toEqual(team.store.items.flatMap(() => ["name", "id", "level"]))
        expect(team.store.shuffle()).toBe(true)
        expect(scene.audioDirector.commerce.report.mock.calls).toEqual([["refreshOffers"],["refused"]])
        expect(scene.playerGold).toBe(0)
    })
    it("favours a field copy in the influenced offers and resets the PRD only for a relevant offer", () => {
        const { team, scene } = setup()
        addToBoard(team, makeUnit(scene, { id: "own", name: "offered", level: 1, cell: 0 }))
        scene.runProgression.storePrdMisses = 5
        registry.getAllRegistered.mockReturnValue(["offered", "other"])
        const definition = (name: string) => ({ offerDto: (id: string, level: number) => dtoFor(id, name, level) })
        registry.randomDefinition.mockImplementation(() => definition("other"))
        registry.definition.mockImplementation((name: string) => definition(name))
        let id = 0
        vi.spyOn(RNG, "uuid").mockImplementation(() => `copy-${++id}`)
        vi.spyOn(RNG, "characterLevel").mockReturnValue(1)
        const fractions = [0.999, 0.4, 0, 0.8]
        vi.spyOn(RNG, "fraction").mockImplementation(() => fractions.shift() ?? 0)

        expect(team.store.shuffle()).toBe(true)

        expect(team.store.items.map((item) => item.character.name)).toEqual(["other", "other", "other", "offered", "other"])
        expect(scene.runProgression.storePrdMisses).toBe(0)
        expect(scene.playerGold).toBe(100)
        expect(team.store.items.every((item) => item.cost === team.store.getCost(item.character.level))).toBe(true)
    })

    it("groups equal names, keeping B highlighted while selling C by id", () => {
        const { team, scene } = setup()
        const selected = new Map<string, string>()
        team.bench.characters = ["A", "B", "C"].map((id) => dtoFor(id, "same", id === "A" ? 3 : 2))
        const groups = () => groupsOf(team.bench.characters, selected)
        expect(groups()).toHaveLength(1)
        expect(groups()[0].current.id).toBe("A")
        selected.set("same", "B")
        const gold = scene.playerGold
        expect(team.bench.sell("C")).toBe(true)
        expect(team.bench.sell("C")).toBe(false)
        expect(scene.playerGold).toBe(gold + team.store.getCost(2))
        expect(groups()[0].current.id).toBe("B")
        registry.load.mockImplementation((d: CharacterDto) => makeUnit(scene, d))
        expect(team.bench.summon("B", cellToCenter(geometry, cells[0]))).toBe(true)
        expect(groups()[0].current.id).toBe("A")
        team.bench.sell("A")
        expect(groups()).toEqual([])
    })
    it("persists the purchase and never charges again for the same offer after a reload", () => {
        const { scene, team } = setup()
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, { id: dto.id, name: dto.name }))
        const offer = team.store.items[0]

        team.store.buy(offer.character.id, { kind: "board", cell: cells[1] })
        const goldAfterFirstBuy = scene.playerGold
        expect(team.getById(offer.character.id)).toBeDefined()

        const reloaded = new CharacterStore(team)
        reloaded.load()
        const sameOffer = reloaded.items.find((entry) => entry.character.id === offer.character.id)!
        expect(sameOffer.sold).toBe(true)

        reloaded.buy(sameOffer.character.id, { kind: "board", cell: cells[1] })
        expect(scene.playerGold).toBe(goldAfterFirstBuy)
        expect(team.getChildren().filter((unit) => unit.id === offer.character.id)).toHaveLength(1)
    })

    it("refuses an unsaved stale offer whose unit is already owned, without charging", () => {
        const { scene, team } = setup()
        addToBoard(team, makeUnit(scene, { id: "offer", name: "offered", cell: 0 }))
        const stale = team.store.items[0]
        const gold = scene.playerGold

        team.store.buy(stale.character.id, { kind: "board", cell: cells[1] })

        expect(scene.playerGold).toBe(gold)
        expect(stale.sold).toBe(true)
        expect(team.bench.characters).toEqual([])
        expect(registry.load).not.toHaveBeenCalled()
    })
})
