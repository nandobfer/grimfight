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
export type LegacyVisualLayout = "svg" | "lpc" | "procedural"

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
    { name: "jacrost", kind: "character", legacy: "svg" },
    { name: "jadis", kind: "character", legacy: "lpc" },
    { name: "zombie", kind: "monster", legacy: "lpc" },
    { name: "demonic", kind: "monster", legacy: "lpc" },
    { name: "skeleton", kind: "monster", legacy: "lpc" },
    { name: "arthas", kind: "character", legacy: "lpc" },
    { name: "lalatina", kind: "character", legacy: "lpc" },
    { name: "mordred", kind: "character", legacy: "lpc" },
    { name: "maximus", kind: "character", legacy: "lpc" },
    { name: "dracula", kind: "character", legacy: "lpc" },
    { name: "lizwan", kind: "character", legacy: "lpc" },
    { name: "laherce", kind: "character", legacy: "lpc" },
    { name: "megumin", kind: "character", legacy: "lpc" },
    { name: "zairon", kind: "character", legacy: "lpc" },
    { name: "vania", kind: "character", legacy: "lpc" },
    { name: "chichi", kind: "character", legacy: "lpc" },
    { name: "frank", kind: "character", legacy: "lpc" },
    { name: "reno", kind: "character", legacy: "lpc" },
    { name: "banguela", kind: "character", legacy: "lpc" },
    { name: "rukia", kind: "character", legacy: "lpc" },
    { name: "ymir", kind: "character", legacy: "lpc" },
    { name: "helyna", kind: "character", legacy: "lpc", forms: ["druid_bear", "druid_cat"] },
    { name: "rokmora", kind: "character", legacy: "svg" },
    { name: "yue", kind: "character", legacy: "svg" },
    { name: "melo", kind: "character", legacy: "lpc" },
    { name: "ragnaros", kind: "character", legacy: "svg" },
    { name: "freud", kind: "character", legacy: "lpc" },
    { name: "fandral", kind: "character", legacy: "svg" },
    { name: "statikk", kind: "character", legacy: "lpc" },
    { name: "robilton", kind: "character", legacy: "svg" },
    { name: "melisandre", kind: "character", legacy: "svg" },
    { name: "grok", kind: "character", legacy: "lpc" },
    { name: "clover", kind: "character", legacy: "svg" },
    { name: "saulo", kind: "character", legacy: "svg" },
    { name: "silvia", kind: "character", legacy: "svg" },
    { name: "nala", kind: "character", legacy: "svg" },
    { name: "maricuri", kind: "character", legacy: "svg" },
    { name: "edno", kind: "character", legacy: "svg" },
    { name: "lucio", kind: "character", legacy: "svg" },
    { name: "antonio", kind: "character", legacy: "svg" },
    { name: "sorita", kind: "character", legacy: "svg" },
    { name: "rodolfo", kind: "character", legacy: "svg" },
    { name: "slime", kind: "monster", legacy: "procedural" },
    { name: "skeleton_cryomancer", kind: "monster", legacy: "lpc" },
    { name: "skeleton_assassin", kind: "monster", legacy: "lpc" },
    { name: "skeleton_pyromancer", kind: "monster", legacy: "lpc" },
    { name: "armored_skeleton", kind: "monster", legacy: "lpc" },
    { name: "skeleton_drainer", kind: "monster", legacy: "lpc" },
    { name: "skeleton_necromancer", kind: "monster", legacy: "lpc" },
    { name: "skeleton_archer", kind: "monster", legacy: "lpc" },
]

/** Own key, outside the run keys: a new run never clears it and saves never read it. */
export const LEGACY_CREATURE_VISUALS_STORAGE_KEY = "legacy-creature-visuals"

export type CreatureVisualChoice = "atlas" | "legacy"

export function rigAtlasMigration(name: string): RigAtlasMigration | undefined {
    return RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === name)
}

/** Files of a rig atlas and of the legacy visual it replaced, relative to public/assets. */
export interface RigAtlasPaths {
    texturePath: string
    atlasPath: string
    legacyPath?: string
}

/**
 * Where a rig atlas lives, for the exporter (writes it) and the game (loads it): the single source of
 * these paths. The atlas never takes the legacy file's name, so the legacy visual stays in public/
 * for the reversal:
 * - character replacing an SVG: `characters/<name>.{png,json}` next to `<name>.svg`;
 * - character replacing an LPC sheet (`characters/<name>.png`): `characters/<name>-rig.{png,json}`;
 * - monster (legacy LPC `monsters/<name>.png`): `monsters/<name>-rig.{png,json}`.
 */
export function rigAtlasPaths(migration: RigAtlasMigration): RigAtlasPaths {
    const { name, kind, legacy } = migration
    const directory = kind === "monster" ? "spritesheets/monsters" : "spritesheets/characters"
    const legacyPath = legacy === "procedural" ? undefined : `${directory}/${name}.${legacy === "svg" ? "svg" : "png"}`
    const base = kind === "character" && legacy === "svg" ? `${directory}/${name}` : `${directory}/${name}-rig`
    return { texturePath: `${base}.png`, atlasPath: `${base}.json`, legacyPath }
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
    if (name === "slime" && !rigAtlasMigration(name)) return "legacy"
    if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
    return legacy.has(name) ? "legacy" : "atlas"
}

/**
 * One entry per texture of a migration: the creature's own, then each form's (same kind and legacy
 * layout, so every form follows `rigAtlasPaths` like the creature does).
 */
export function rigAtlasTextures(migration: RigAtlasMigration): RigAtlasMigration[] {
    const { name, kind, legacy } = migration
    return [{ name, kind, legacy }, ...(migration.forms ?? []).map((form) => ({ name: form, kind, legacy }))]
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
