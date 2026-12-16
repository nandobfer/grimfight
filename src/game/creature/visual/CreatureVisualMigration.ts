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
    /**
     * Extra textures the creature switches to while it plays (GRI-56: Helyna's bear and jaguar forms).
     * Each form has its own atlas and legacy sheet, always follows the creature's choice and never has
     * a switch or a portrait of its own.
     */
    forms?: readonly string[]
}

export const RIG_ATLAS_MIGRATIONS: readonly RigAtlasMigration[] = [
    { name: "dranho", kind: "character", legacy: "svg" },
    { name: "iago", kind: "character", legacy: "svg" },
    { name: "zombie", kind: "monster", legacy: "lpc" },
    { name: "helyna", kind: "character", legacy: "lpc", forms: ["druid_bear", "druid_cat"] },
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
export function creatureVisualChoice(name: string, legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()): CreatureVisualChoice {
    if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
    return legacy.has(name) ? "legacy" : "atlas"
}

export interface RigAtlasPaths {
    /** Atlas page, relative to public/assets. */
    texturePath: string
    /** Atlas JSON (frames, animations, clips), relative to public/assets. */
    atlasPath: string
}

/**
 * Where a rig atlas lives, relative to public/assets: one rule for the exporter, the game and the
 * tests. A character replacing an SVG writes `characters/<name>.{png,json}` next to its `<name>.svg`;
 * a creature replacing an LPC sheet (`<name>.png`) writes `<name>-rig.{png,json}`, so the legacy
 * sheet stays in place for the reversal.
 */
export function rigAtlasPaths(name: string, kind: RigAtlasKind, legacy: LegacyVisualLayout): RigAtlasPaths {
    const directory = kind === "monster" ? "monsters" : "characters"
    const base = kind === "character" && legacy === "svg" ? name : `${name}-rig`
    return { texturePath: `spritesheets/${directory}/${base}.png`, atlasPath: `spritesheets/${directory}/${base}.json` }
}

/** The legacy visual a rig atlas replaced, relative to public/assets (kept for the reversal). */
export function legacyVisualPath(name: string, kind: RigAtlasKind, legacy: LegacyVisualLayout): string {
    const directory = kind === "monster" ? "monsters" : "characters"
    return `spritesheets/${directory}/${name}.${legacy === "svg" ? "svg" : "png"}`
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
