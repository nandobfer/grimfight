import { describe, expect, it, vi } from "vitest"
import {
    LEGACY_CREATURE_VISUALS_STORAGE_KEY,
    RIG_ATLAS_MIGRATIONS,
    creatureVisualChoice,
    loadLegacyCreatureVisuals,
    saveLegacyCreatureVisuals,
} from "../../src/game/creature/visual/CreatureVisualMigration"
import { canSwitchCreatureVisuals, legacyCreatureVisualsChanged, switchCreatureVisuals, type CreatureVisualSwitchHost } from "../../src/game/creature/visual/CreatureVisualSwitch"
import { GAME_RECORDS_KEY, RUN_STORAGE_KEYS } from "../../src/game/tools/RunStorage"

function memoryStorage(initial: Record<string, string> = {}) {
    const values = new Map(Object.entries(initial))
    return {
        values,
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
    }
}

function host(overrides: Partial<CreatureVisualSwitchHost> = {}) {
    const calls: string[] = []
    const value: CreatureVisualSwitchHost = {
        state: "idle",
        isDebugSessionActive: () => false,
        saveRun: () => calls.push("saveRun"),
        ...overrides,
    }
    return { value, calls }
}

describe("creature visual migration list", () => {
    it("lists the three pilots: two characters and a monster, from SVG and LPC sheets", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).toEqual(expect.arrayContaining(["dranho", "iago", "zombie"]))
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "zombie")).toMatchObject({ kind: "monster", legacy: "lpc" })
    })

    it("plays the atlas by default and the legacy visual only for the creatures chosen", () => {
        const storage = memoryStorage()
        expect(creatureVisualChoice("iago", loadLegacyCreatureVisuals(storage))).toBe("atlas")

        expect(saveLegacyCreatureVisuals(["iago"], storage)).toBe(true)
        const legacy = loadLegacyCreatureVisuals(storage)
        expect(creatureVisualChoice("iago", legacy)).toBe("legacy")
        expect(creatureVisualChoice("dranho", legacy)).toBe("atlas")
        expect(() => creatureVisualChoice("skeleton", legacy)).toThrow(/not a creature migrated/)
    })

    it("drops unknown names and invalid data instead of failing", () => {
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: "not json" }))).toEqual(new Set())
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify({ zombie: true }) }))).toEqual(new Set())
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["zombie", "skeleton", 3]) }))).toEqual(new Set(["zombie"]))
        expect(loadLegacyCreatureVisuals(undefined)).toEqual(new Set())
        const throwing = { getItem: () => { throw new Error("blocked") } }
        expect(loadLegacyCreatureVisuals(throwing)).toEqual(new Set())
    })

    it("saving and loading is idempotent, and an empty choice removes the key", () => {
        const storage = memoryStorage()
        saveLegacyCreatureVisuals(["zombie", "iago", "zombie", "unknown"], storage)
        const first = storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
        saveLegacyCreatureVisuals(loadLegacyCreatureVisuals(storage), storage)
        expect(storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(first)
        expect(loadLegacyCreatureVisuals(storage)).toEqual(new Set(["iago", "zombie"]))

        saveLegacyCreatureVisuals([], storage)
        expect(storage.values.has(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(false)
    })

    it("uses its own key, never one of the run keys", () => {
        expect([...RUN_STORAGE_KEYS, GAME_RECORDS_KEY]).not.toContain(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
    })
})

describe("switching visuals from the debug menu", () => {
    it("only between rounds and without a debug session", () => {
        expect(canSwitchCreatureVisuals({ state: "idle", isDebugSessionActive: () => false })).toBe(true)
        expect(canSwitchCreatureVisuals({ state: "fighting", isDebugSessionActive: () => false })).toBe(false)
        expect(canSwitchCreatureVisuals({ state: "idle", isDebugSessionActive: () => true })).toBe(false)
    })

    it("saves the run, stores the choice and reloads, in that order, without touching run keys", () => {
        const storage = memoryStorage({ progress: "{\"floor\":7}" })
        const order: string[] = []
        const { value } = host({ saveRun: () => order.push(`saveRun:${storage.values.has(LEGACY_CREATURE_VISUALS_STORAGE_KEY)}`) })
        const reload = vi.fn(() => order.push(`reload:${storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)}`))

        expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe(true)
        expect(order).toEqual(["saveRun:false", 'reload:["zombie"]'])
        expect(storage.values.get("progress")).toBe("{\"floor\":7}")
    })

    it("refuses during a round, during a debug session or when nothing changed: nothing saved, no reload", () => {
        const storage = memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["iago"]) })
        for (const overrides of [{ state: "fighting" }, { isDebugSessionActive: () => true }]) {
            const { value, calls } = host(overrides)
            const reload = vi.fn()
            expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe(false)
            expect(calls).toEqual([])
            expect(reload).not.toHaveBeenCalled()
        }
        const { value, calls } = host()
        const reload = vi.fn()
        expect(legacyCreatureVisualsChanged(["iago"], storage)).toBe(false)
        expect(switchCreatureVisuals(value, ["iago"], { storage, reload })).toBe(false)
        expect(calls).toEqual([])
        expect(reload).not.toHaveBeenCalled()
        expect(storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(JSON.stringify(["iago"]))
    })
})
