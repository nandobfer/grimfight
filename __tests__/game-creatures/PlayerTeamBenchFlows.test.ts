import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import type { StoreItem } from "../../src/game/creature/character/CharacterStore"
import { BoardGeometry, cellToCenter, playerCellOrder, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { calculateMaxCharactersInBoard } from "../../src/game/creature/character/boardLimit"

// Exercises the real PlayerTeam / Bench / CharacterStore flows that move units and items,
// with Phaser replaced by a minimal Group and plain fake units.

vi.mock("phaser", () => ({ Events: { EventEmitter } }))
vi.mock("../../src/game/tools/DamageChart", () => ({ DamageChart: class {} }))
vi.mock("../../src/game/systems/Traits/TraitsRegistry", () => ({ TraitsRegistry: { compTraits: () => [] } }))

const registry = vi.hoisted(() => ({ load: vi.fn(), create: vi.fn(), random: vi.fn() }))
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
    const scene = {
        state: "idle" as "idle" | "fighting",
        isHydratingSavedRun: false,
        max_bench_size: Infinity,
        playerGold: 100,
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
        saveProgress: vi.fn(),
        storage,
    }
    return scene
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

function setup() {
    const scene = makeScene()
    // A saved store keeps CharacterStore from shuffling through the registry.
    const offer: StoreItem = { character: dtoFor("offer", "offered"), cost: 1, sold: false }
    storage().setItem("store", JSON.stringify([offer]))
    const team = new PlayerTeam(scene as never, true)
    scene.team = team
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
})

describe("buying from the store", () => {
    it("persists the purchase and never charges again for the same offer after a reload", () => {
        const { scene, team } = setup()
        registry.load.mockImplementation((dto: CharacterDto) => makeUnit(scene, { id: dto.id, name: dto.name }))
        const offer = team.store.items[0]

        team.store.buy(offer)
        const goldAfterFirstBuy = scene.playerGold
        expect(team.getById(offer.character.id)).toBeDefined()

        const reloaded = new CharacterStore(team)
        const sameOffer = reloaded.items.find((entry) => entry.character.id === offer.character.id)!
        expect(sameOffer.sold).toBe(true)

        reloaded.buy(sameOffer)
        expect(scene.playerGold).toBe(goldAfterFirstBuy)
        expect(team.getChildren().filter((unit) => unit.id === offer.character.id)).toHaveLength(1)
    })

    it("refuses an unsaved stale offer whose unit is already owned, without charging", () => {
        const { scene, team } = setup()
        addToBoard(team, makeUnit(scene, { id: "offer", name: "offered", cell: 0 }))
        const stale = team.store.items[0]
        const gold = scene.playerGold

        team.store.buy(stale)

        expect(scene.playerGold).toBe(gold)
        expect(stale.sold).toBe(true)
        expect(team.bench.characters).toEqual([])
        expect(registry.load).not.toHaveBeenCalled()
    })
})
