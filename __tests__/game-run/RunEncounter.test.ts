import { describe, expect, it } from "vitest"
import { restoreEncounter, type EncounterCatalogCheck, type SavedEncounter } from "../../src/game/systems/Run/RunEncounter"

const check: EncounterCatalogCheck = {
    hasMonster: (name) => ["skeleton", "forest_wolf", "skeleton_king"].includes(name),
    hasItem: (key) => ["sword", "sinergizer"].includes(key),
    hasTrait: (name) => name === "warrior",
    hasCatalog: (version) => version === 1 || version === 2,
}

const saved = (patch: Partial<SavedEncounter> = {}): SavedEncounter => ({
    catalog: 2,
    floor: 4,
    seed: 1337,
    limit: 9,
    monsters: [
        { name: "forest_wolf", scaleSteps: [1.4], items: ["sword"] },
        { name: "skeleton", scaleSteps: [], items: [{ key: "sinergizer", trait: "warrior" }] },
    ],
    ...patch,
})

describe("saved encounter of the floor in progress", () => {
    it("redraws a save written before the encounter existed with the legacy catalog", () => {
        expect(restoreEncounter(undefined, 4, 1, check)).toEqual({ catalog: 1, changed: false })
    })

    it("rebuilds a complete record of the current floor as saved", () => {
        const record = saved()
        expect(restoreEncounter(structuredClone(record), 4, 1, check)).toEqual({ encounter: record, catalog: 2, changed: false })
        const boss = saved({ floor: 10, monsters: [{ name: "skeleton_king", scaleSteps: [], bossTargetCR: 10, items: ["sword"] }] })
        expect(restoreEncounter(structuredClone(boss), 10, 1, check).encounter).toEqual(boss)
    })

    it("draws the current catalog once the record belongs to another floor", () => {
        expect(restoreEncounter(saved({ floor: 3 }), 4, 1, check)).toEqual({ changed: false })
    })

    it("keeps the readable catalog of an invalid record and asks for a repair", () => {
        const broken = { ...saved(), monsters: [{ name: "gone", scaleSteps: [], items: [] }] }
        expect(restoreEncounter(broken, 4, 1, check)).toEqual({ catalog: 2, changed: true })
        const badItem = saved({ monsters: [{ name: "skeleton", scaleSteps: [], items: ["vanished"] }] })
        expect(restoreEncounter(badItem, 4, 1, check)).toEqual({ catalog: 2, changed: true })
        const legacy = { ...saved({ catalog: 1 }), seed: "x" }
        expect(restoreEncounter(legacy, 4, 1, check)).toEqual({ catalog: 1, changed: true })
    })

    it("falls back to the current catalog when nothing can be read", () => {
        expect(restoreEncounter("garbage", 4, 1, check)).toEqual({ changed: true })
        expect(restoreEncounter({ ...saved(), catalog: 99, monsters: "x" }, 4, 1, check)).toEqual({ catalog: undefined, changed: true })
    })

    it("rejects invalid scaling steps instead of building a wrong monster", () => {
        const record = saved({ monsters: [{ name: "skeleton", scaleSteps: [-1], items: [] }] })
        expect(restoreEncounter(record, 4, 1, check).encounter).toBeUndefined()
    })
})
