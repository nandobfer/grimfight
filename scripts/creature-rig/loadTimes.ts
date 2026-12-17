/**
 * Load times measured in the running game (browser, Playwright evidence of each migration), kept in
 * `docs/evidence/gri-36/load-times.json` so every regeneration of the inventory carries them: the
 * exporter cannot measure a browser load itself. Pure (Node + Vitest).
 */
import { existsSync, readFileSync } from "node:fs"

export interface MeasuredLoadTime {
    /** Median load time of the legacy visual (ms), through the game's own visual definition. */
    legacyMedianMs: number
    /** Median load time of the rig atlas (PNG + JSON, ms), through the same definition. */
    atlasMedianMs: number
    /** Samples per visual behind each median. */
    runs: number
    /** Evidence file (relative to the repository root) and the section holding the samples. */
    evidence: string
    measuredAt: string
    /** SHA-256 of the atlas files measured (PNG and JSON): a later export with other bytes makes the row stale. */
    atlasSha256: { png: string; json: string }
}

export interface LoadTimeTable {
    method: string
    creatures: Record<string, MeasuredLoadTime>
}

function isMeasuredLoadTime(value: unknown): value is MeasuredLoadTime {
    if (!value || typeof value !== "object") return false
    const row = value as Record<string, unknown>
    return (
        typeof row.legacyMedianMs === "number" &&
        Number.isFinite(row.legacyMedianMs) &&
        typeof row.atlasMedianMs === "number" &&
        Number.isFinite(row.atlasMedianMs) &&
        typeof row.runs === "number" &&
        typeof row.evidence === "string" &&
        typeof row.measuredAt === "string" &&
        typeof (row.atlasSha256 as Record<string, unknown> | undefined)?.png === "string" &&
        typeof (row.atlasSha256 as Record<string, unknown> | undefined)?.json === "string"
    )
}

/** Reads the table; a missing file is an empty table, a malformed one fails loudly. */
export function readLoadTimes(file: string): LoadTimeTable {
    if (!existsSync(file)) return { method: "", creatures: {} }
    const data = JSON.parse(readFileSync(file, "utf8")) as { method?: unknown; creatures?: unknown }
    if (!data || typeof data !== "object" || !data.creatures || typeof data.creatures !== "object") throw new Error(`${file}: expected { method, creatures }`)
    for (const [creature, row] of Object.entries(data.creatures)) {
        if (!isMeasuredLoadTime(row)) throw new Error(`${file}: invalid load time for "${creature}"`)
    }
    return { method: typeof data.method === "string" ? data.method : "", creatures: data.creatures as Record<string, MeasuredLoadTime> }
}

/** The inventory field of one creature: its measured load times, or nothing when never measured. */
export function inventoryLoadTime(table: LoadTimeTable, creature: string): { loadTime: MeasuredLoadTime } | Record<string, never> {
    const row = table.creatures[creature]
    return row ? { loadTime: row } : {}
}
