import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import type { CharacterDto } from "../../src/game/creature/character/Character"

vi.mock("phaser", () => ({ Events: { EventEmitter } }))

const registry = vi.hoisted(() => ({ load: vi.fn(), create: vi.fn() }))
vi.mock("../../src/game/creature/CharacterRegistry", () => ({ CharacterRegistry: registry }))

const { Bench } = await import("../../src/game/creature/character/Bench")
const { EventBus } = await import("../../src/game/tools/EventBus")

function dto(id: string, overrides: Partial<CharacterDto> = {}): CharacterDto {
    return { id, name: "dracula", level: 1, boardX: 0, boardY: 0, abilityDescription: "", baseCritDamageMultiplier: 1.5, items: [], ...overrides }
}

function makeStorage() {
    const data = new Map<string, string>()
    return {
        data,
        getItem: vi.fn((key: string) => data.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => void data.set(key, value)),
    }
}

function makeTeam(options: { state?: "idle" | "fighting"; boardCount?: number; maxBoard?: number; boardIds?: string[] } = {}) {
    const boardIds = new Set(options.boardIds ?? [])
    const scene = {
        state: options.state ?? "idle",
        max_bench_size: Infinity,
        max_characters_in_board: options.maxBoard ?? 3,
        playerGold: 0,
        changePlayerGold: vi.fn(),
    }
    const team = {
        scene,
        getById: vi.fn((id: string) => (boardIds.has(id) ? { id } : undefined)),
        countActive: vi.fn(() => options.boardCount ?? 0),
        add: vi.fn(),
        discardCharacter: vi.fn(),
        getMatchingCharacters: vi.fn(() => [] as unknown[]),
        store: { getCost: vi.fn(() => 1) },
    }
    return team
}

let storage: ReturnType<typeof makeStorage>

beforeEach(() => {
    storage = makeStorage()
    vi.stubGlobal("localStorage", storage)
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    registry.load.mockReset()
    registry.create.mockReset()
    registry.load.mockImplementation((data: CharacterDto) => ({ id: data.id, name: data.name, items: new Set() }))
})

afterEach(() => {
    EventBus.removeAllListeners()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

function benchWith(team: ReturnType<typeof makeTeam>, characters: CharacterDto[]) {
    const bench = new Bench(team as never)
    bench.characters = characters
    return bench
}

describe("Bench.summon transaction", () => {
    it("keeps the bench entry and leaves nothing behind when building the unit fails", () => {
        const team = makeTeam()
        const bench = benchWith(team, [dto("a")])
        registry.load.mockImplementation(() => {
            throw new Error("load failed")
        })

        expect(bench.summon("a")).toBe(false)
        expect(bench.getCharacter("a")).toBeDefined()
        expect(team.add).not.toHaveBeenCalled()
    })

    it("discards the partial unit and keeps the entry when joining the board fails", () => {
        const team = makeTeam()
        const bench = benchWith(team, [dto("a")])
        team.add.mockImplementation(() => {
            throw new Error("no free cell")
        })

        expect(bench.summon("a")).toBe(false)
        const built = registry.load.mock.results[0].value
        expect(team.discardCharacter).toHaveBeenCalledWith(built)
        expect(bench.getCharacter("a")).toBeDefined()
    })

    it("does nothing without a free slot even for a legacy force request", () => {
        const team = makeTeam({ boardCount: 3, maxBoard: 3 })
        const bench = benchWith(team, [dto("a")])

        expect(bench.summon("a")).toBe(false)
        expect(registry.load).not.toHaveBeenCalled()
        expect(bench.characters).toHaveLength(1)

        expect(Reflect.apply(bench.summon, bench, ["a", true])).toBe(false)
    })

    it("never summons outside idle", () => {
        const team = makeTeam({ state: "fighting" })
        const bench = benchWith(team, [dto("a")])

        expect(bench.summon("a")).toBe(false)
        expect(registry.load).not.toHaveBeenCalled()
        expect(bench.characters).toHaveLength(1)
    })

    it("refuses an id that is already on the board", () => {
        const team = makeTeam({ boardIds: ["a"] })
        const bench = benchWith(team, [dto("a")])

        expect(bench.summon("a")).toBe(false)
        expect(registry.load).not.toHaveBeenCalled()
    })

    it("builds the unit without items, then removes the entry exactly once", () => {
        const team = makeTeam()
        const bench = benchWith(team, [dto("a", { items: ["sword"], boardX: 9, boardY: 9 }), dto("b")])
        const removeSpy = vi.spyOn(bench, "remove")
        const onSelect = vi.fn()
        EventBus.on("select-char", onSelect)

        expect(bench.summon("a")).toBe(true)

        const loaded = registry.load.mock.calls[0][0] as CharacterDto
        expect(loaded).toMatchObject({ id: "a", items: [], boardX: 0, boardY: 0 })
        expect(team.add).toHaveBeenCalledOnce()
        expect(removeSpy).toHaveBeenCalledOnce()
        expect(team.add.mock.invocationCallOrder[0]).toBeLessThan(removeSpy.mock.invocationCallOrder[0])
        expect(bench.characters.map((character) => character.id)).toEqual(["b"])
        expect(onSelect).toHaveBeenCalledOnce()
    })
})

describe("Bench persistence and level-up", () => {
    it("loads an old save with items in the bench without them and persists the cleanup", () => {
        storage.data.set("bench", JSON.stringify([dto("a", { items: ["sword", "bow"] }), dto("a")]))
        const bench = new Bench(makeTeam() as never)
        // the scene loads the saved bench when it loads the run
        bench.load()

        expect(bench.characters).toHaveLength(1)
        expect(bench.characters[0].items).toEqual([])
        const saved = JSON.parse(storage.data.get("bench")!) as CharacterDto[]
        expect(saved).toEqual(bench.characters)
    })

    it("stores added units without equipment", () => {
        const bench = new Bench(makeTeam() as never)
        bench.add(dto("a", { items: ["sword"] }))

        expect(bench.getCharacter("a")?.items).toEqual([])
    })

    it("defers a level-up that needs board units while fighting", () => {
        const team = makeTeam({ state: "fighting" })
        team.getMatchingCharacters.mockReturnValue([{ id: "board" }])
        const bench = benchWith(team, [dto("a")])

        bench.add(dto("b"))

        expect(registry.load).not.toHaveBeenCalled()
        expect(registry.create).not.toHaveBeenCalled()
        expect(bench.characters.map((character) => character.id)).toEqual(["a", "b"])
    })

    it("drops bench entries whose unit already stands on the board", () => {
        const bench = benchWith(makeTeam(), [dto("a"), dto("b")])
        bench.reconcileWithBoard(["a"])

        expect(bench.characters.map((character) => character.id)).toEqual(["b"])
    })
})
