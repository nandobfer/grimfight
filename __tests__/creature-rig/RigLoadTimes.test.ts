import { describe, expect, it } from "vitest"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inventoryLoadTime, readLoadTimes } from "../../scripts/creature-rig/loadTimes"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"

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

    // Chichi (GRI-65), Melo (GRI-67) and Fandral (GRI-69) were measured by their own evidence.
    it.each(["chichi", "melo", "fandral", "slime", "skeleton_cryomancer", "skeleton_assassin", "skeleton_pyromancer", "skeleton_drainer", "skeleton_necromancer", "skeleton_archer"])("records %s's legacy and atlas medians from the samples of the evidence", (creature) => {
        const measured = table.creatures[creature]
        expect(measured).toBeDefined()
        const [file, section] = measured.evidence.split("#")
        const evidence = JSON.parse(readFileSync(join(root, file), "utf8")) as Record<string, { creature: string; visual: string; medianMs: number; samples: number[] }[]>
        const rows = evidence[section].filter((row) => row.creature === creature)
        expect(measured.legacyMedianMs).toBe(rows.find((row) => row.visual === "legacy")!.medianMs)
        expect(measured.atlasMedianMs).toBe(rows.find((row) => row.visual === "atlas")!.medianMs)
        for (const row of rows) expect(row.samples).toHaveLength(measured.runs)
    })

    it("every measured row belongs to the committed atlas: same PNG and JSON bytes, same page as the measured one", () => {
        const sha256 = (file: string) => createHash("sha256").update(readFileSync(join(root, "public/assets", file))).digest("hex")
        for (const [creature, row] of Object.entries(table.creatures)) {
            const entry = CREATURE_RIGS.find((rig) => rig.name === creature)!
            expect(entry, creature).toBeDefined()
            expect(row.atlasSha256, creature).toEqual({ png: sha256(entry.texturePath), json: sha256(entry.atlasPath) })
            const [file, section] = row.evidence.split("#")
            const evidence = JSON.parse(readFileSync(join(root, file), "utf8")) as Record<string, { creature: string; visual: string; files?: Record<string, string> }[]>
            const atlasRow = evidence[section].find((measured) => measured.creature === creature && measured.visual === "atlas")!
            expect(atlasRow.files, creature).toEqual({ [entry.texturePath]: row.atlasSha256.png, [entry.atlasPath]: row.atlasSha256.json })
        }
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
