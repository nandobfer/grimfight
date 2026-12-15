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
