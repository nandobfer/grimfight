import { describe, expect, it } from "vitest"
import {
    defaultProgress,
    RunCatalog,
    sanitizeCharacterDtos,
    sanitizeProgress,
    sanitizeStoreItems,
} from "../../src/game/systems/Run/RunSaveSchema"
import { STORE_PRD_MAX_MISSES } from "../../src/game/creature/character/StoreReroll"

// Names that "still exist": everything else stands for content removed from the game.
const catalog: RunCatalog = {
    hasTrait: () => false,
    hasItem: (key) => ["sword", "bow", "rod"].includes(key),
    hasAugment: (name) => ["colossus", "attacker"].includes(name),
    hasCharacter: (name) => ["nala", "clover"].includes(name),
}

const augment = (name: string, chosenFloor: number) => ({ name, chosenFloor, description: "", values: {}, descriptionValues: {} })

const unit = (id: string, overrides: Record<string, unknown> = {}) => ({
    id,
    name: "nala",
    level: 2,
    boardX: 480,
    boardY: 600,
    abilityDescription: "text",
    baseCritDamageMultiplier: 1.5,
    items: ["sword"],
    ...overrides,
})

describe("progress sanitizer", () => {
    it("treats a missing store PRD counter as zero and keeps every valid value", () => {
        const saved = { ...defaultProgress(), floor: 4, playerGold: 10, playerLives: 3 }
        const missing = { ...saved } as Record<string, unknown>
        delete missing.storePrdMisses
        expect(sanitizeProgress(missing, catalog)).toMatchObject({
            value: expect.objectContaining({ storePrdMisses: 0 }),
            changed: false,
        })
        for (let misses = 0; misses <= STORE_PRD_MAX_MISSES; misses++) {
            const result = sanitizeProgress({ ...saved, storePrdMisses: misses }, catalog)
            expect(result.changed).toBe(false)
            expect(result.value.storePrdMisses).toBe(misses)
        }
        expect(sanitizeProgress({ ...saved, storePrdMisses: STORE_PRD_MAX_MISSES }, catalog).changed).toBe(false)
    })

    it("repairs an invalid store PRD counter to zero and reports it", () => {
        const saved = { ...defaultProgress(), floor: 4, playerGold: 10, playerLives: 3 }
        for (const invalid of [-1, 1.5, STORE_PRD_MAX_MISSES + 1, 99, "3", null, Number.NaN]) {
            const result = sanitizeProgress({ ...saved, storePrdMisses: invalid }, catalog)
            expect(result.changed).toBe(true)
            expect(result.dropped).toContain("storePrdMisses")
            expect(result.value.storePrdMisses).toBe(0)
            expect(sanitizeProgress(result.value, catalog).changed).toBe(false)
        }
    })

    it("repairs only invalid anvil data and never infers rewards from old augments", () => {
        const saved = { ...defaultProgress(), floor: 10, playerAugments: [augment("anvil", 10)] }
        const registry = { ...catalog, hasAugment: (name: string) => name === "anvil" }
        const offer = { floor: 10, id: "a", keys: ["bow", "removed", "rod", "bow"] }
        const read = (floor: unknown) => sanitizeProgress({ ...saved, pendingItemChoices: { floor, augment: offer } }, registry)
        expect(sanitizeProgress(saved, registry).value.pendingItemChoices).toBeUndefined()
        for (const invalid of [null, { ...offer, floor: 9 }, { ...offer, id: "" }, { ...offer, keys: [] }]) {
            expect(read(invalid).value.pendingItemChoices).toEqual({ augment: { ...offer, keys: ["bow", "rod"] } })
            expect(read(invalid).changed).toBe(true)
        }
        const claimed = { ...saved, claimedItemChoiceFloors: [10], pendingItemChoices: { floor: offer, augment: offer } }
        expect(sanitizeProgress(claimed, registry).value.pendingItemChoices?.floor).toBeUndefined()
        expect(sanitizeProgress({ ...claimed, playerAugments: [] }, registry).value.pendingItemChoices).toBeUndefined()
    })
    it("retains valid size and seed when the selected theme was removed", () => {
        const progress = {...defaultProgress(),floor:14,playerGold:42}
        const configuration = {...progress.configuration,arenaSizeId:'expanded',appearance:{theme:'removed',seed:123}}
        const first = sanitizeProgress({...progress,configuration},catalog)
        expect(first.changed).toBe(true)
        expect(first.value).toEqual({...progress,configuration:{...configuration,appearance:{theme:'dark-dungeon',seed:123}}})
        expect(sanitizeProgress(first.value,catalog).changed).toBe(false)
    })
    it("keeps a complete save as it is", () => {
        const saved = {
            configuration: defaultProgress().configuration,
            floor: 7,
            playerGold: 12,
            playerLives: 4,
            version: "v1.1.0",
            availableItems: ["sword", "bow"],
            playerAugments: [augment("colossus", 5)],
            enemyAugments: [augment("attacker", 6)],
            claimedItemChoiceFloors: [],
        }

        const result = sanitizeProgress(saved, catalog)

        expect(result.changed).toBe(false)
        expect(result.dropped).toEqual([])
        expect(result.value).toMatchObject(saved)
    })

    it("drops only the item or augment that no longer exists and keeps every other record", () => {
        const result = sanitizeProgress(
            {
                floor: 7,
                playerGold: 12,
                playerLives: 4,
                availableItems: ["sword", "removed-item", "bow"],
                playerAugments: [augment("removed-augment", 5), augment("colossus", 5)],
                enemyAugments: [augment("attacker", 6), { chosenFloor: 1 }],
            },
            catalog
        )

        expect(result.changed).toBe(true)
        expect(result.value.availableItems).toEqual(["sword", "bow"])
        expect(result.value.playerAugments.map((entry) => entry.name)).toEqual(["colossus"])
        expect(result.value.enemyAugments.map((entry) => entry.name)).toEqual(["attacker"])
        expect({ floor: result.value.floor, gold: result.value.playerGold, lives: result.value.playerLives }).toEqual({ floor: 7, gold: 12, lives: 4 })
    })

    it("keeps a known augment but leaves out the fields it can't use, so the instance keeps its own", () => {
        const result = sanitizeProgress(
            {
                floor: 7,
                playerGold: 1,
                playerLives: 2,
                enemyAugments: [
                    { name: "attacker", chosenFloor: 6, values: null, descriptionValues: "x", description: 3 },
                    { name: "colossus", chosenFloor: -1, values: { boost: "big", extra: 2 }, descriptionValues: { boost: { value: 5, color: "x" }, bad: { value: {} } } },
                ],
            },
            catalog
        )

        expect(result.changed).toBe(true)
        const [attacker, colossus] = result.value.enemyAugments
        expect(attacker).toEqual({ name: "attacker", chosenFloor: 6 })
        expect(colossus).toEqual({ name: "colossus", values: { extra: 2 }, descriptionValues: { boost: { value: 5, color: "x" } } })
    })

    it("keeps the run identity of the save", () => {
        expect(sanitizeProgress({ floor: 2, playerGold: 1, playerLives: 2, runId: "run-a" }, catalog).value.runId).toBe("run-a")
        expect(sanitizeProgress({ floor: 2, playerGold: 1, playerLives: 2, runId: 4 }, catalog).value.runId).toBeUndefined()
    })

    it("replaces invalid numbers with the new-run values, field by field", () => {
        const defaults = defaultProgress()
        const result = sanitizeProgress({ floor: Number.NaN, playerGold: "lots", playerLives: 0, availableItems: ["rod"] }, catalog)

        expect(result.changed).toBe(true)
        expect(result.value.floor).toBe(defaults.floor)
        expect(result.value.playerGold).toBe(defaults.playerGold)
        expect(result.value.playerLives).toBe(defaults.playerLives)
        expect(result.value.availableItems).toEqual(["rod"])
    })

    it("treats missing optional lists as empty without reporting a repair", () => {
        const result = sanitizeProgress({ floor: 3, playerGold: 1, playerLives: 2 }, catalog)

        expect(result.changed).toBe(true)
        expect(result.value.configuration).toEqual(defaultProgress().configuration)
        expect(sanitizeProgress(result.value,catalog).changed).toBe(false)
        expect(result.value.availableItems).toEqual([])
        expect(result.value.claimedItemChoiceFloors).toEqual([])
    })

    it("cleans claimed item floors without losing the valid ones", () => {
        const result = sanitizeProgress({ floor: 3, playerGold: 1, playerLives: 2, claimedItemChoiceFloors: [10, 10, -1, "x", 20] }, catalog)

        expect(result.changed).toBe(true)
        expect(result.value.claimedItemChoiceFloors).toEqual([10, 20])
    })

    it("is stable: sanitizing a sanitized value changes nothing", () => {
        const first = sanitizeProgress({ floor: "x", playerGold: 3, playerLives: 2, availableItems: ["sword", "gone"] }, catalog)
        const second = sanitizeProgress(JSON.parse(JSON.stringify(first.value)), catalog)

        expect(second.changed).toBe(false)
        expect(second.value).toEqual(first.value)
    })

    it("falls back to the new-run values for something that is not a progress object", () => {
        expect(sanitizeProgress([1, 2], catalog)).toMatchObject({ value: defaultProgress(), changed: true })
        expect(sanitizeProgress(undefined, catalog)).toMatchObject({ value: defaultProgress(), changed: false })
    })
})

describe("board sanitizer", () => {
    it("keeps a unit whose item was removed, with its other items", () => {
        const result = sanitizeCharacterDtos([unit("a", { items: ["sword", "removed-item", "bow"] })], catalog)

        expect(result.changed).toBe(true)
        expect(result.value).toHaveLength(1)
        expect(result.value[0].items).toEqual(["sword", "bow"])
        expect(result.value[0]).toMatchObject({ id: "a", level: 2, boardX: 480, boardY: 600 })
    })

    it("gives an empty item list to a unit saved without one instead of discarding it", () => {
        const { items: _items, ...withoutItems } = unit("a")
        const result = sanitizeCharacterDtos([withoutItems], catalog)

        expect(result.changed).toBe(true)
        expect(result.value).toEqual([expect.objectContaining({ id: "a", items: [] })])
    })

    it("drops only entries without identity or with a removed character", () => {
        const result = sanitizeCharacterDtos([unit("a"), unit("", {}), unit("b", { name: "removed-character" }), null, unit("c", { name: "clover" })], catalog)

        expect(result.value.map((dto) => dto.id)).toEqual(["a", "c"])
        expect(result.changed).toBe(true)
    })

    it("fixes an invalid level or position instead of discarding the unit", () => {
        const result = sanitizeCharacterDtos([unit("a", { level: 0, boardX: "left", boardY: null })], catalog)

        expect(result.value[0]).toMatchObject({ id: "a", level: 1, boardX: 0, boardY: 0 })
    })

    it("keeps repeated ids (the scene gives the copy a new id) and reports a clean board as unchanged", () => {
        const result = sanitizeCharacterDtos([unit("a"), unit("a")], catalog)

        expect(result.value).toHaveLength(2)
        expect(result.changed).toBe(false)
    })

    it("reads a missing board as empty and a non-list board as a repair", () => {
        expect(sanitizeCharacterDtos(undefined, catalog)).toEqual({ value: [], changed: false, dropped: [] })
        expect(sanitizeCharacterDtos({ a: 1 }, catalog).changed).toBe(true)
    })
})

describe("store sanitizer", () => {
    it("keeps valid offers and drops only the invalid ones", () => {
        const result = sanitizeStoreItems(
            [
                { character: unit("a", { items: [] }), cost: 1, sold: false },
                { character: unit("b", { name: "removed-character" }), cost: 1, sold: false },
                { character: unit("c", { items: [] }), cost: "free", sold: false },
                { character: unit("d", { items: [] }), cost: 3, sold: true },
            ],
            catalog
        )

        expect(result.changed).toBe(true)
        expect(result.value.map((offer) => [offer.character.id, offer.sold])).toEqual([
            ["a", false],
            ["d", true],
        ])
    })

    it("reports a clean store as unchanged", () => {
        const offers = [{ character: unit("a", { items: [] }), cost: 1, sold: false }]
        expect(sanitizeStoreItems(offers, catalog)).toMatchObject({ value: offers, changed: false })
    })
})
