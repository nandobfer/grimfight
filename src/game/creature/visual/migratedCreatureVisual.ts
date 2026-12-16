import type { CreatureVisualDefinition } from "./CreatureVisualDefinition"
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
 * `migratedCreatureVisual` while the creature is listed in `RIG_ATLAS_MIGRATIONS`, its own legacy
 * visual once the entry is removed: dropping the entry reverts the creature for good instead of
 * breaking the registry at load time.
 */
export function migratedOrLegacyCreatureVisual(
    name: string,
    legacyVisual: () => CreatureVisualDefinition,
    legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()
): CreatureVisualDefinition {
    return rigAtlasMigration(name) ? migratedCreatureVisual(name, legacy) : legacyVisual()
}
