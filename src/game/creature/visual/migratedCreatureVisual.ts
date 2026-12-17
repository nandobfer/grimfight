import type { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import { legacyAttackSheet } from "./LegacyAttackSheets"
import { creatureVisualChoice, pageLegacyCreatureVisuals, rigAtlasMigration } from "./CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "./JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "./SpritesheetCreatureVisualDefinition"

/** Frame the exporter lists first in every rig atlas: a full-size source frame (sizes the Arcade body). */
export const RIG_ATLAS_INITIAL_FRAME = "idle_down_0"

/**
 * Visual of a creature listed in `RIG_ATLAS_MIGRATIONS`: its rig atlas, or its legacy visual when
 * the player chose it in the debug menu. Both use the creature name as texture key, and only one
 * of them is registered per page load.
 */
export function migratedCreatureVisual(name: string, legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()): CreatureVisualDefinition {
    const migration = rigAtlasMigration(name)
    if (!migration && legacyAttackSheet(name)) return SpritesheetCreatureVisualDefinition.character(name)
    if (!migration) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)

    if (creatureVisualChoice(name, legacy) === "atlas") {
        return JsonAtlasCreatureVisualDefinition.fromMigration(migration, RIG_ATLAS_INITIAL_FRAME)
    }

    if (migration.legacy === "lpc") {
        return migration.kind === "monster" ? SpritesheetCreatureVisualDefinition.monster(name) : SpritesheetCreatureVisualDefinition.character(name)
    }
    return migration.kind === "monster" ? SvgSpritesheetCreatureVisualDefinition.monster(name) : SvgSpritesheetCreatureVisualDefinition.character(name)
}

/**
 * Registry form of `migratedCreatureVisual`: the migrated visual while the creature is listed in
 * `RIG_ATLAS_MIGRATIONS`, otherwise `undefined`, so the registry installs its default legacy sheet.
 * Removing the entry then reverts the creature for good with no other edit, and the registry keeps
 * loading (and registering the rest of the catalog).
 */
export function rigAtlasVisualOrDefault(name: string, legacy?: ReadonlySet<string>): CreatureVisualDefinition | undefined {
    if (!rigAtlasMigration(name)) return undefined
    return migratedCreatureVisual(name, legacy)
}

/**
 * Registry form of `migratedCreatureVisual` for a character that replaced a standard SVG sheet
 * (GRI-70): the migrated visual while it is listed in `RIG_ATLAS_MIGRATIONS`, otherwise its SVG sheet
 * (`characters/<name>.svg`, never removed from public/). Removing the entry then reverts the character
 * for good with no other edit and without breaking the registry.
 */
export function rigAtlasVisualOrSvg(name: string, legacy?: ReadonlySet<string>): CreatureVisualDefinition {
    if (!rigAtlasMigration(name)) return SvgSpritesheetCreatureVisualDefinition.character(name)
    return migratedCreatureVisual(name, legacy)
}
