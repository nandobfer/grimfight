/**
 * Creatures migrated from their legacy visual to a rig atlas (GRI-36), and the local choice to play
 * the legacy visual again. Pure (no Phaser): the registries read it once, when each creature is
 * registered, so a change takes effect on the next page load.
 *
 * - Migrate one more creature: export its atlas (`pnpm atlas:creatures`) and add it here.
 * - Revert one creature for good: remove its entry (its legacy file stays in public/).
 * - Revert locally (debug menu): its name goes to `LEGACY_CREATURE_VISUALS_STORAGE_KEY`.
 *
 * Saves never store the visual (only names, ids, items and positions), so switching visuals does
 * not touch any run key and needs no save migration.
 */

import type { StorageLike } from "../../tools/RunStorage"

export type RigAtlasKind = "character" | "monster"
export type LegacyVisualLayout = "svg" | "lpc"

export interface RigAtlasMigration {
    name: string
    kind: RigAtlasKind
    /** Layout of the visual the atlas replaced (the one the reversal plays again). */
    legacy: LegacyVisualLayout
}

export const RIG_ATLAS_MIGRATIONS: readonly RigAtlasMigration[] = [
    { name: "dranho", kind: "character", legacy: "svg" },
    { name: "iago", kind: "character", legacy: "svg" },
    { name: "zombie", kind: "monster", legacy: "lpc" },
    { name: "skeleton", kind: "monster", legacy: "lpc" },
    { name: "ymir", kind: "character", legacy: "lpc" },
]

/** Own key, outside the run keys: a new run never clears it and saves never read it. */
export const LEGACY_CREATURE_VISUALS_STORAGE_KEY = "legacy-creature-visuals"

export type CreatureVisualChoice = "atlas" | "legacy"

export function rigAtlasMigration(name: string): RigAtlasMigration | undefined {
    return RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === name)
}

/** Migrated creatures the player chose to see with their legacy visual. Unknown names and invalid data are dropped. */
export function loadLegacyCreatureVisuals(storage: Pick<StorageLike, "getItem"> | undefined = safeLocalStorage()): Set<string> {
    try {
        const raw = storage?.getItem(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
        if (!raw) return new Set()
        const parsed: unknown = JSON.parse(raw)
        if (!Array.isArray(parsed)) return new Set()
        return new Set(parsed.filter((name): name is string => typeof name === "string" && Boolean(rigAtlasMigration(name))))
    } catch {
        return new Set()
    }
}

let pageChoice: ReadonlySet<string> | undefined

/**
 * The legacy choice of this page load, read once and shared by everything that depends on it: the
 * creature registries (sprites) and `CharacterAvatar` (portraits). Another tab may change the stored
 * choice meanwhile; this page keeps the visual it registered until it reloads, and so do its portraits.
 */
export function pageLegacyCreatureVisuals(): ReadonlySet<string> {
    return (pageChoice ??= loadLegacyCreatureVisuals())
}

/** Stores the legacy choice (only migrated names, sorted). Returns whether it was written. */
export function saveLegacyCreatureVisuals(names: Iterable<string>, storage: Pick<StorageLike, "setItem" | "removeItem"> | undefined = safeLocalStorage()): boolean {
    const valid = [...new Set(names)].filter((name) => Boolean(rigAtlasMigration(name))).sort()
    try {
        if (!storage) return false
        if (valid.length === 0) storage.removeItem(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
        else storage.setItem(LEGACY_CREATURE_VISUALS_STORAGE_KEY, JSON.stringify(valid))
        return true
    } catch {
        return false
    }
}

/** Visual a migrated creature plays: its atlas unless the legacy one was chosen. */
export function creatureVisualChoice(name: string, legacy: ReadonlySet<string> = loadLegacyCreatureVisuals()): CreatureVisualChoice {
    if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
    return legacy.has(name) ? "legacy" : "atlas"
}

export interface RigAtlasPaths {
    /** Atlas PNG written by `pnpm atlas:creatures`, relative to public/assets. */
    texture: string
    /** Atlas JSON next to it. */
    json: string
    /** Legacy visual the atlas replaced; it stays in public/ for the reversal. */
    legacy: string
}

/**
 * Where a rig atlas and the visual it replaced live (relative to public/assets). The exporter and the
 * game factories both read it, so they never disagree. An atlas never takes the legacy file's path:
 * - character with an SVG legacy: `characters/<name>.{png,json}` next to `<name>.svg`;
 * - character with an LPC legacy: `characters/<name>-rig.{png,json}`, since `<name>.png` is the LPC sheet;
 * - monster (always LPC): `monsters/<name>-rig.{png,json}` next to `<name>.png`.
 */
export function rigAtlasPaths(name: string, kind: RigAtlasKind, legacy: LegacyVisualLayout): RigAtlasPaths {
    const directory = kind === "monster" ? "spritesheets/monsters" : "spritesheets/characters"
    const base = legacy === "lpc" ? `${directory}/${name}-rig` : `${directory}/${name}`
    return {
        texture: `${base}.png`,
        json: `${base}.json`,
        legacy: `${directory}/${name}.${legacy === "lpc" ? "png" : "svg"}`,
    }
}

/** Portrait exported from the rig (`pnpm atlas:creatures`), relative to public/assets. */
export function rigPortraitPath(name: string): string {
    return `portraits/${name}-rig.webp`
}

/** Portrait drawn for the legacy visual (and for every character without a rig), relative to public/assets. */
export function legacyPortraitPath(name: string): string {
    return `portraits/${name}.webp`
}

/**
 * Portrait `CharacterAvatar` shows (relative to public/assets): the rig portrait while a migrated
 * character plays its atlas; the legacy portrait when the legacy visual was chosen, for characters
 * that were never migrated and for monsters (they have no rig portrait). Never throws.
 */
export function characterPortraitPath(name: string, legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()): string {
    const migration = rigAtlasMigration(name)
    if (migration?.kind === "character" && creatureVisualChoice(name, legacy) === "atlas") return rigPortraitPath(name)
    return legacyPortraitPath(name)
}

function safeLocalStorage(): StorageLike | undefined {
    try {
        return typeof localStorage === "undefined" ? undefined : localStorage
    } catch {
        return undefined
    }
}
