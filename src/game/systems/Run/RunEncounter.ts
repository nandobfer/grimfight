import { isSavedItem, itemKey, type SavedItem } from "../Items/SavedItem"

/**
 * The encounter of the floor in progress, as saved with the run progress (Phaser-free).
 *
 * The draw itself is reproducible from the floor, the seed, the enemy limit, the catalog version
 * and, since version 6, the theme of the arena on screen; the composition is still stored so a
 * reload never depends on the registration order of a later catalog, and the enemy items are
 * stored because they are rolled with the global gameplay RNG, whose state is not part of the save.
 */
export interface SavedEncounterMonster {
    name: string
    /** Multipliers applied in order by the planner (ordinary floors). */
    scaleSteps: number[]
    /** Boss target CR (boss floors). */
    bossTargetCR?: number
    items: SavedItem[]
}

export interface SavedEncounter {
    /** Monster catalog version the floor was drawn from. */
    catalog: number
    floor: number
    seed: number
    limit?: number
    monsters: SavedEncounterMonster[]
}

/** Which saved names still exist. */
export interface EncounterCatalogCheck {
    hasMonster(name: string): boolean
    hasItem(key: string): boolean
    hasTrait(name: string): boolean
    hasCatalog(version: number): boolean
}

export interface EncounterRestore {
    /** A complete record of this floor: rebuilt as saved, nothing is rolled. */
    encounter?: SavedEncounter
    /** Catalog to draw this floor from when no complete record survives. */
    catalog?: number
    changed: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
}

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0
const integer = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

function sanitizeMonster(raw: unknown, check: EncounterCatalogCheck): SavedEncounterMonster | undefined {
    if (!isRecord(raw) || typeof raw.name !== "string" || !check.hasMonster(raw.name)) return undefined
    if (!Array.isArray(raw.scaleSteps) || !raw.scaleSteps.every(positive)) return undefined
    if (raw.bossTargetCR !== undefined && !positive(raw.bossTargetCR)) return undefined
    if (!Array.isArray(raw.items)) return undefined
    const items = raw.items.filter(
        (item): item is SavedItem => isSavedItem(item) && check.hasItem(itemKey(item)) && (typeof item === "string" || check.hasTrait(item.trait)),
    )
    if (items.length !== raw.items.length) return undefined
    const monster: SavedEncounterMonster = { name: raw.name, scaleSteps: [...raw.scaleSteps], items }
    if (raw.bossTargetCR !== undefined) monster.bossTargetCR = raw.bossTargetCR
    return monster
}

/**
 * What the saved progress says about the encounter of `floor`:
 * - no field (a save from before the encounter was stored): the floor is drawn again from the
 *   legacy catalog, so the current floor keeps the enemies the player was facing;
 * - a complete, valid record of this floor: rebuilt as saved;
 * - a record of another floor: the floor already advanced, the current catalog applies;
 * - an invalid record: the valid catalog is kept when it can be read, otherwise the current one,
 *   and the save is repaired with the new draw.
 */
export function restoreEncounter(raw: unknown, floor: number, legacyCatalog: number, check: EncounterCatalogCheck): EncounterRestore {
    if (raw === undefined) return { catalog: legacyCatalog, changed: false }
    if (!isRecord(raw)) return { changed: true }
    const catalog = integer(raw.catalog) && check.hasCatalog(raw.catalog) ? raw.catalog : undefined
    if (raw.floor !== floor) return { changed: raw.floor !== undefined && !integer(raw.floor) }
    const monsters = Array.isArray(raw.monsters) ? raw.monsters.map((monster) => sanitizeMonster(monster, check)) : []
    const valid =
        catalog !== undefined &&
        integer(raw.seed) &&
        (raw.limit === undefined || (integer(raw.limit) && raw.limit > 0)) &&
        monsters.length > 0 &&
        monsters.every((monster) => monster !== undefined)
    if (!valid) return { catalog, changed: true }
    const encounter: SavedEncounter = { catalog, floor, seed: raw.seed as number, monsters: monsters as SavedEncounterMonster[] }
    if (raw.limit !== undefined) encounter.limit = raw.limit as number
    return { encounter, catalog, changed: false }
}
