import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Real CharacterStore, Bench and CharacterRegistry on the Phaser runtime stub.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Bench } from "../../src/game/creature/character/Bench"
import type { CharacterDto } from "../../src/game/creature/character/Character"
import { CharacterStore } from "../../src/game/creature/character/CharacterStore"
import { RNG } from "../../src/game/tools/RNG"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import { StoreOfferAffinity, type StoreTraitDefinition } from "../../src/game/creature/character/StoreOfferPolicy"
import {
    PAID_REROLL_COST,
    STORE_BASE_WEIGHT,
    STORE_SHARED_TRAIT_WEIGHT,
    STORE_STAGE_COMPLETION_WEIGHT,
} from "../../src/game/creature/character/StoreReroll"
import { createCreatureScene, installMemoryStorage } from "../support/creatureWorld"

void Game

/** RNG answers fixed in advance: the same script always yields the same offers. */
function scriptRng(names: string[], levels: number[]) {
    let pick = 0
    let uuid = 0
    let level = 0
    vi.spyOn(RNG, "pick").mockImplementation(<T>(array: T[]) => {
        const name = names[pick++ % names.length]
        return (array.includes(name as T) ? name : array[0]) as T
    })
    vi.spyOn(RNG, "uuid").mockImplementation(() => `offer-${uuid++}`)
    vi.spyOn(RNG, "characterLevel").mockImplementation(() => levels[level++ % levels.length])
    return () => {
        pick = 0
        uuid = 0
        level = 0
    }
}

function createStore(highestLevel = 3) {
    const { scene } = createCreatureScene({ playerGold: 100, changePlayerGold: vi.fn() })
    const bench = { getHighestLevelChar: () => highestLevel, characters: [] }
    const team = { scene, bench, getHighestLevelChar: () => highestLevel }
    const store = Object.create(CharacterStore.prototype) as CharacterStore
    Object.assign(store, { team, scene, items: [] })
    return store
}

interface RichBoardUnit {
    name: string
    level?: number
    grantedTraits?: string[]
    merging?: boolean
}

function createRichStore(options: {
    board?: RichBoardUnit[]
    bench?: { name: string; level?: number }[]
    misses?: number
    gold?: number
    state?: "idle" | "fighting"
} = {}) {
    const { scene } = createCreatureScene({ playerGold: options.gold ?? 100, state: options.state ?? "idle" })
    scene.runProgression.storePrdMisses = options.misses ?? 0
    const saveProgress = vi.fn()
    scene.saveProgress = saveProgress
    scene.changePlayerGold = vi.fn((gold: number) => void (scene.playerGold = gold))
    const board = (options.board ?? []).map((unit) => ({
        name: unit.name,
        level: unit.level ?? 1,
        merging: unit.merging ?? false,
        items: (unit.grantedTraits ?? []).map((trait) => ({ grantedTrait: trait })),
    }))
    const benchDtos = (options.bench ?? []).map((unit, index) => ({
        id: `bench-${index}`,
        name: unit.name,
        level: unit.level ?? 1,
        boardX: 0,
        boardY: 0,
        abilityDescription: "",
        baseCritDamageMultiplier: 1,
        items: [],
    }))
    const bench = {
        getHighestLevelChar: () => benchDtos.reduce((highest, unit) => Math.max(highest, unit.level), 0),
        characters: benchDtos,
        isMergeDonor: () => false,
    }
    const team = {
        scene,
        bench,
        getChildren: () => board,
        getHighestLevelChar: () => board.reduce((highest, unit) => Math.max(highest, unit.level), 0),
    }
    const store = Object.create(CharacterStore.prototype) as CharacterStore
    Object.assign(store, { team, scene, items: [] })
    return { store, scene, team, board, bench, saveProgress }
}

function scriptDraws(options: {
    uniformNames: string[]
    levels: number[]
    fractions: number[]
}) {
    let pick = 0
    let uuid = 0
    let level = 0
    let fraction = 0
    const pickSpy = vi.spyOn(RNG, "pick").mockImplementation(<T>(array: T[]) => {
        const name = options.uniformNames[pick++ % options.uniformNames.length]
        if (!array.includes(name as T)) throw new Error(`Unexpected uniform candidate: ${name}`)
        return name as T
    })
    vi.spyOn(RNG, "uuid").mockImplementation(() => `offer-${++uuid}`)
    const levelSpy = vi.spyOn(RNG, "characterLevel").mockImplementation(() => {
        const answer = options.levels[level++ % options.levels.length]
        return answer
    })
    const fractionSpy = vi.spyOn(RNG, "fraction").mockImplementation(() => {
        if (fraction >= options.fractions.length) throw new Error("Unexpected extra fraction draw")
        return options.fractions[fraction++]
    })
    return {
        pickSpy,
        levelSpy,
        fractionSpy,
        consumed: () => ({ picks: pick, levels: level, fractions: fraction }),
    }
}

function actualTraits(): StoreTraitDefinition[] {
    return TraitsRegistry.entries().map(({ name, entry }) => {
        const trait = new entry.ctor(entry.comp)
        return { name, comp: entry.comp, stages: Array.from(trait.stages.keys()) }
    })
}

function builtOfferDto(name: string, id: string, level: number): CharacterDto {
    const { scene } = createCreatureScene()
    const unit = CharacterRegistry.create(name, scene, id)
    unit.levelUpTo(level)
    if (unit.level === 1) unit.calculateStats()
    return unit.getDto()
}

beforeEach(() => {
    installMemoryStorage()
})

afterEach(() => vi.restoreAllMocks())

describe("store offers from lightweight definitions", () => {
    const names = CharacterRegistry.getAllRegistered().slice(0, 5)
    const levels = [1, 2, 3, 2, 1]

    it("repeats the same offers for the same controlled draws, without building combatants", () => {
        const reset = scriptRng(names, levels)
        const build = vi.spyOn(Creature.prototype, "createAnimations")
        const store = createStore()

        store.shuffle()
        const first = structuredClone(store.items)
        reset()
        store.shuffle()

        expect(store.items).toEqual(first)
        expect(build).not.toHaveBeenCalled()
    })

    it("prices, levels and describes each offer as the real unit would", () => {
        scriptRng(names, levels)
        const store = createStore()

        store.shuffle()

        expect(store.items.map((item) => item.character.name)).toEqual(names)
        store.items.forEach((item, index) => {
            expect(item.sold).toBe(false)
            expect(item.character.level).toBe(levels[index])
            expect(item.cost).toBe(store.getCost(levels[index]))
            expect(item.character).toEqual(builtOfferDto(item.character.name, item.character.id, item.character.level))
        })
    })

    it("persists the shuffled offers", () => {
        scriptRng(names, levels)
        const storage = installMemoryStorage()
        const store = createStore()

        store.shuffle()

        expect(JSON.parse(storage.get("store") ?? "[]")).toEqual(store.items)
    })
})

describe("store offers influenced by the current composition", () => {
    it("keeps three uniform offers and draws two influenced offers from real registered traits", () => {
        const { store } = createRichStore({
            board: [
                { name: "freud", level: 1 },
                { name: "yue", level: 1 },
                { name: "dranho", level: 1 },
            ],
            misses: 0,
        })
        const fractions = Array.from({ length: 200 }, (_, index) => (index % 99) / 100)
        const draws = scriptDraws({
            uniformNames: ["mordred", "maximus", "laherce"],
            levels: [1],
            fractions,
        })
        const build = vi.spyOn(Creature.prototype, "createAnimations")

        store.shuffle()

        expect(store.items).toHaveLength(5)
        expect(store.items.slice(0, 3).map((item) => item.character.name)).toEqual(["mordred", "maximus", "laherce"])
        expect(draws.pickSpy).toHaveBeenCalledTimes(3)
        expect(draws.levelSpy).toHaveBeenCalledTimes(5)
        expect(draws.fractionSpy.mock.calls.length).toBeGreaterThanOrEqual(3)
        expect(new Set(store.items.map((item) => item.character.id)).size).toBe(5)
        expect(store.items.every((item) => item.cost === store.getCost(item.character.level))).toBe(true)
        expect(build).not.toHaveBeenCalled()
    })

    it("answers to the composition with the same uniform draws and levels", () => {
        const uniformNames = ["mordred", "megumin", "mordred"]
        const draw = (board: RichBoardUnit[]) => {
            vi.restoreAllMocks()
            installMemoryStorage()
            const { store } = createRichStore({ board, misses: 0 })
            // Keep the weighted pool fixed so new pilots cannot move the draw boundaries.
            vi.spyOn(CharacterRegistry, "getAllRegistered").mockReturnValue(["mordred", "megumin"])
            scriptDraws({
                uniformNames,
                levels: [1],
                fractions: [0.99, 0.5, 0.5],
            })
            store.shuffle()
            return store.items.map((item) => item.character.name)
        }

        const lone = draw([{ name: "mordred", level: 1 }])
        const arcanists = draw([
            { name: "freud", level: 1 },
            { name: "yue", level: 1 },
            { name: "dranho", level: 1 },
        ])
        expect(lone.slice(0, 3)).toEqual(uniformNames)
        expect(arcanists.slice(0, 3)).toEqual(uniformNames)
        expect(lone.slice(3)).toEqual(["mordred", "mordred"])
        expect(arcanists.slice(3)).toEqual(["megumin", "megumin"])
    })

    it("projects real traits with stages, granted equipment, copies and tavern copies", () => {
        const traits = actualTraits()
        const withBoard = (context: Parameters<typeof StoreOfferAffinity>[0]) => new StoreOfferAffinity(context)

        // Arcanist already active and still has the next stage to reach; the third distinct
        // Arcanist is relevant, while a fresh lateral activation is not.
        const arcanist = withBoard({
            board: [
                { name: "freud", level: 1 },
                { name: "yue", level: 1 },
            ],
            bench: [],
            traits,
        })
        expect(arcanist.isRelevant("dranho", 1)).toBe(true)
        expect(arcanist.isRelevant("grok", 1)).toBe(false)

        // Duplicate copies on the field do not inflate the distinct count of their trait.
        const oneCopy = withBoard({ board: [{ name: "freud", level: 1 }], bench: [], traits })
        const twoCopies = withBoard({
            board: [
                { name: "freud", level: 1 },
                { name: "freud", level: 2 },
            ],
            bench: [],
            traits,
        })
        expect(twoCopies.weight("yue")).toBeCloseTo(oneCopy.weight("yue"))

        // Tavern copies never add trait composition.
        const tavernOnly = withBoard({ board: [], bench: [{ name: "grok", level: 1 }], traits })
        expect(tavernOnly.weight("mordred")).toBeCloseTo(STORE_BASE_WEIGHT)

        // A Sinergizer grant on the field counts once even for a natural member.
        const granted = withBoard({
            board: [{ name: "freud", level: 1, grantedTraits: ["Attacker"] }],
            bench: [],
            traits,
        })
        expect(granted.weight("grok")).toBeCloseTo(
            STORE_BASE_WEIGHT + STORE_SHARED_TRAIT_WEIGHT + STORE_STAGE_COMPLETION_WEIGHT,
        )

        // Destiny uses its consecutive registered stages; Druid is complete at its only stage.
        const destiny = withBoard({
            board: [
                { name: "rodolfo", level: 1 },
                { name: "sorita", level: 1 },
            ],
            bench: [],
            traits,
        })
        expect(destiny.isRelevant("iago", 1)).toBe(true)
        const druid = withBoard({
            board: [{ name: "helyna", level: 1 }],
            bench: [],
            traits,
        })
        expect(druid.isRelevant("rokmora", 1)).toBe(false)
        expect(druid.weight("rokmora")).toBeCloseTo(STORE_BASE_WEIGHT + STORE_SHARED_TRAIT_WEIGHT)

        // Board and tavern copies still make a merge relevant for the offered level only.
        const mergeOnlyBench = withBoard({
            board: [],
            bench: [
                { name: "grok", level: 1 },
                { name: "grok", level: 1 },
            ],
            traits,
        })
        expect(mergeOnlyBench.isRelevant("grok", 1)).toBe(true)
        expect(mergeOnlyBench.isRelevant("grok", 2)).toBe(false)
    })

    it("follows the PRD curve, guarantees direction after the cap and resets only on a relevant offer", () => {
        installMemoryStorage()
        const { store, scene, saveProgress } = createRichStore({
            board: [{ name: "grok", level: 1 }],
            misses: 0,
        })
        const fractions = [
            // five failed updates: PRD roll fails, then two weighted draws pick a non-relevant name
            0.99, 0, 0,
            0.99, 0, 0,
            0.99, 0, 0,
            0.99, 0, 0,
            0.99, 0, 0,
            // sixth update: guaranteed direction, both slots eligible, second slot directed
            0.999, 0.75, 0, 0,
        ]
        scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels: [1],
            fractions,
        })

        for (let step = 1; step <= 5; step++) {
            store.shuffle()
            expect(scene.runProgression.storePrdMisses).toBe(step)
            expect(store.items.some((item) => item.character.name === "grok")).toBe(false)
        }

        store.shuffle()
        expect(scene.runProgression.storePrdMisses).toBe(0)
        expect(store.items.slice(0, 3).map((item) => item.character.name)).toEqual(["nala", "mordred", "vania"])
        expect(store.items.slice(3).map((item) => item.character.name)).toEqual(["mordred", "grok"])
        expect(saveProgress).toHaveBeenCalledTimes(6)

        // A relevant uniform offer resets the counter even when another slot was not directed.
        scene.runProgression.storePrdMisses = 3
        vi.mocked(RNG.fraction).mockReset()
        vi.mocked(RNG.fraction)
            .mockReturnValueOnce(0.99) // no direction at this miss level
            .mockReturnValueOnce(0) // weighted slot 1
            .mockReturnValueOnce(0) // weighted slot 2
        vi.mocked(RNG.pick).mockRestore()
        vi.spyOn(RNG, "pick").mockImplementation(<T>(_array: T[]) => "grok" as T)
        store.shuffle()
        expect(scene.runProgression.storePrdMisses).toBe(0)
        expect(store.items.some((item) => item.character.name === "grok")).toBe(true)
    })

    it("keeps the counter capped when no candidate is eligible and leaves it untouched on refused attempts", () => {
        installMemoryStorage()
        const { store, scene } = createRichStore({
            board: [{ name: "grok", level: 1 }],
            misses: 4,
        })
        scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels: [3], // no level-one field copy or merge is offered at this level
            fractions: [
                0.99, 0, 0,
                0.5, 0, 0, // guarantee check with no eligible candidate: both slots still weighted normal
            ],
        })
        store.shuffle()
        expect(scene.runProgression.storePrdMisses).toBe(5)
        store.shuffle()
        expect(scene.runProgression.storePrdMisses).toBe(5)
        const offers = structuredClone(store.items)
        const offersCounter = scene.runProgression.storePrdMisses

        const fractionsBefore = vi.mocked(RNG.fraction).mock.calls.length
        scene.playerGold = 0
        expect(store.shuffle(false)).toBe(false)
        scene.playerGold = 100
        scene.state = "fighting"
        expect(store.shuffle(false)).toBe(false)

        expect(scene.runProgression.storePrdMisses).toBe(offersCounter)
        expect(store.items).toEqual(offers)
        expect(vi.mocked(RNG.fraction).mock.calls.length).toBe(fractionsBefore)
    })

    it("charges paid refreshes, keeps free refreshes free and persists the counter with the offers", () => {
        installMemoryStorage()
        const { store, scene, saveProgress } = createRichStore({
            board: [{ name: "grok", level: 1 }],
            misses: 0,
            gold: 10,
        })
        scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels: [1],
            fractions: [0.99, 0, 0, 0.99, 0, 0],
        })

        store.shuffle()
        expect(scene.playerGold).toBe(10)
        expect(scene.runProgression.storePrdMisses).toBe(1)

        store.shuffle(false)
        expect(scene.playerGold).toBe(10 - PAID_REROLL_COST)
        expect(scene.runProgression.storePrdMisses).toBe(2)
        expect(saveProgress).toHaveBeenCalledTimes(2)
    })

    it("delivers each rolled level and price when PRD directs the only eligible slot", () => {
        const { store, scene } = createRichStore({
            board: [{ name: "grok", level: 4 }],
            bench: [{ name: "vania", level: 5 }],
            misses: 5,
        })
        const levels = [1, 2, 5, 3, 4]
        const draws = scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels,
            fractions: [0.999, 0, 0],
        })

        store.shuffle()

        expect(draws.levelSpy.mock.calls).toEqual(levels.map(() => [5]))
        expect(store.items.map(({ character }) => character.name)).toEqual(["nala", "mordred", "vania", "mordred", "grok"])
        expect(store.items.map(({ character, cost }) => [character.level, cost])).toEqual(
            levels.map((level) => [level, store.getCost(level)]),
        )
        expect(scene.runProgression.storePrdMisses).toBe(0)
    })

    it("keeps Attacker active for a paid refresh during Grok's merge", () => {
        const { store, scene } = createRichStore({
            board: [
                ...Array.from({ length: 3 }, () => ({ name: "grok", merging: true })),
                { name: "vania", level: 2 },
            ],
            misses: 5,
        })
        vi.spyOn(CharacterRegistry, "getAllRegistered").mockReturnValue(["nala", "grok", "iago"])
        scriptDraws({ uniformNames: ["nala"], levels: [1], fractions: [0.999, 0.75, 0, 0] })

        expect(store.shuffle(false)).toBe(true)
        expect(store.items.map(({ character }) => character.name)).toEqual(["nala", "nala", "nala", "nala", "iago"])
        expect(scene.runProgression.storePrdMisses).toBe(0)
    })

    it("excludes copies in a fusion transition from the merge projection", () => {
        installMemoryStorage()
        const { store, scene } = createRichStore({
            board: [{ name: "grok", level: 1, merging: true }],
            bench: [{ name: "grok", level: 1 }],
            misses: 5,
        })
        scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels: [1],
            fractions: [0.999, 0, 0],
        })

        store.shuffle()

        expect(scene.runProgression.storePrdMisses).toBe(5)
    })

    it("recovers a missing store without moving the stored PRD counter", () => {
        const storage = installMemoryStorage()
        storage.delete("store")
        const { store, scene } = createRichStore({
            bench: [{ name: "grok", level: 1 }, { name: "grok", level: 1 }],
            misses: 5,
        })
        const draws = scriptDraws({
            uniformNames: ["nala", "mordred", "vania"],
            levels: [1],
            fractions: [],
        })

        store.load()

        expect(draws.consumed()).toEqual({ picks: 5, levels: 5, fractions: 0 })
        expect(store.items).toHaveLength(5)
        expect(scene.runProgression.storePrdMisses).toBe(5)
        expect(JSON.parse(storage.get("store") ?? "[]")).toEqual(store.items)
    })
})

describe("bench-only merge from lightweight definitions", () => {
    it("adds the next-level unit as data, without building it", () => {
        const name = CharacterRegistry.getAllRegistered()[0]
        vi.spyOn(RNG, "uuid").mockImplementation(() => "merged-id")
        const build = vi.spyOn(Creature.prototype, "createAnimations")
        const { scene } = createCreatureScene({ max_bench_size: 9 })
        const team = { scene, getMatchingCharacters: () => [] }
        const bench = Object.create(Bench.prototype) as Bench
        Object.assign(bench, { team, scene, characters: [] })

        const copy = (id: string) => CharacterRegistry.definition(name).offerDto(id, 1)
        bench.add(copy("a"))
        bench.add(copy("b"))
        bench.add(copy("c"))

        expect(build).not.toHaveBeenCalled()
        expect(bench.characters).toHaveLength(1)
        const [merged] = bench.characters
        expect(merged.id).toBe("merged-id")
        expect(merged.level).toBe(2)
        expect(merged.items).toEqual([])
        expect(merged.abilityDescription).toBe(CharacterRegistry.definition(name).describe(2))
        expect(merged.abilityDescription).toBe(builtOfferDto(name, "merged-id", 2).abilityDescription)
    })
})
