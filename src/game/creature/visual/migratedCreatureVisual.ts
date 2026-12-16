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
        return migration.kind === "monster"
            ? JsonAtlasCreatureVisualDefinition.monster(name, RIG_ATLAS_INITIAL_FRAME)
            : JsonAtlasCreatureVisualDefinition.character(name, RIG_ATLAS_INITIAL_FRAME, migration.legacy)
    }

    if (migration.legacy === "lpc") {
        return migration.kind === "monster" ? SpritesheetCreatureVisualDefinition.monster(name) : SpritesheetCreatureVisualDefinition.character(name)
    }
    return migration.kind === "monster" ? SvgSpritesheetCreatureVisualDefinition.monster(name) : SvgSpritesheetCreatureVisualDefinition.character(name)
}

/**
 * Visual of a creature only while it is listed in `RIG_ATLAS_MIGRATIONS`. Without an entry (the
 * migration was reverted for good) it returns `undefined`, so the registry falls back to the
 * default spritesheet instead of failing when the module loads.
 */
export function listedMigratedCreatureVisual(name: string, legacy?: ReadonlySet<string>): CreatureVisualDefinition | undefined {
    return rigAtlasMigration(name) ? migratedCreatureVisual(name, legacy) : undefined
}
