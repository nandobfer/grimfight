import { describe, expect, it } from "vitest"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inventoryLoadTime, readLoadTimes } from "../../scripts/creature-rig/loadTimes"

// GRI-65: the browser load times of each migration live in docs/evidence/gri-36/load-times.json and
// the exporter copies them into every regenerated inventory row.

const root = process.cwd()
const TABLE = join(root, "docs/evidence/gri-36/load-times.json")
const inventory = JSON.parse(readFileSync(join(root, "docs/evidence/gri-36/inventory.json"), "utf8")) as {
    method: string
    creatures: { creature: string; loadTime?: unknown }[]
}

describe("measured load times in the inventory", () => {
    const table = readLoadTimes(TABLE)

    it("records Chichi's legacy and atlas medians from the samples of her evidence", () => {
        const chichi = table.creatures.chichi
        expect(chichi).toBeDefined()
        const [file, section] = chichi.evidence.split("#")
        const evidence = JSON.parse(readFileSync(join(root, file), "utf8")) as Record<string, { creature: string; visual: string; medianMs: number; samples: number[] }[]>
        const rows = evidence[section].filter((row) => row.creature === "chichi")
        expect(chichi.legacyMedianMs).toBe(rows.find((row) => row.visual === "legacy")!.medianMs)
        expect(chichi.atlasMedianMs).toBe(rows.find((row) => row.visual === "atlas")!.medianMs)
        for (const row of rows) expect(row.samples).toHaveLength(chichi.runs)
    })

    it("the committed inventory carries exactly the measured rows, as the exporter writes them", () => {
        for (const row of inventory.creatures) {
            expect(row.loadTime, row.creature).toEqual(inventoryLoadTime(table, row.creature).loadTime)
        }
        expect(inventory.method).toContain("load-times.json")
    })

    it("a creature never measured gets no load time, a missing table is empty and a malformed one fails", () => {
        expect(inventoryLoadTime(table, "never-measured")).toEqual({})
        const directory = mkdtempSync(join(tmpdir(), "rig-load-times-"))
        expect(readLoadTimes(join(directory, "missing.json")).creatures).toEqual({})
        const malformed = join(directory, "malformed.json")
        writeFileSync(malformed, JSON.stringify({ method: "", creatures: { chichi: { legacyMedianMs: "slow" } } }))
        expect(() => readLoadTimes(malformed)).toThrow(/chichi/)
    })
})
