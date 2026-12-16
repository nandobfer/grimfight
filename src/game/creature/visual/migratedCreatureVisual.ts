import type { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import { creatureVisualChoice, pageLegacyCreatureVisuals, rigAtlasMigration, type CreatureVisualChoice, type RigAtlasMigration } from "./CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "./JsonAtlasCreatureVisualDefinition"
import { ShapeshiftCreatureVisualDefinition } from "./ShapeshiftCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "./SpritesheetCreatureVisualDefinition"

/** Frame the exporter lists first in every rig atlas: a full-size source frame (sizes the Arcade body). */
export const RIG_ATLAS_INITIAL_FRAME = "idle_down_0"

/**
 * Visual of a creature listed in `RIG_ATLAS_MIGRATIONS`: its rig atlas, or its legacy visual when
 * the player chose it in the debug menu. Both use the creature name as texture key, and only one
 * of them is registered per page load. A creature with forms gets them from the same choice.
 */
export function migratedCreatureVisual(name: string, legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()): CreatureVisualDefinition {
    const migration = rigAtlasMigration(name)
    if (!migration) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)

    const choice = creatureVisualChoice(name, legacy)
    const main = textureVisual(name, migration, choice)
    if (!migration.forms?.length) return main
    return new ShapeshiftCreatureVisualDefinition(
        main,
        migration.forms.map((form) => textureVisual(form, migration, choice))
    )
}

/**
 * Visual of a character that shapeshifts into `forms` (Helyna). With a rig migration entry it is
 * `migratedCreatureVisual`; without one (the migration reverted for good) it is the full LPC visual,
 * the character and every form, so the registry never depends on the migration list to boot.
 */
export function shapeshiftCharacterVisual(
    name: string,
    forms: readonly string[],
    migration: RigAtlasMigration | undefined = rigAtlasMigration(name),
    legacy: ReadonlySet<string> = pageLegacyCreatureVisuals()
): CreatureVisualDefinition {
    if (!migration) return lpcShapeshiftCharacterVisual(name, forms)
    if (migration.forms?.join() !== forms.join()) {
        throw new Error(`Rig migration of "${name}" lists forms [${migration.forms?.join(", ") ?? ""}], expected [${forms.join(", ")}]`)
    }
    return migratedCreatureVisual(name, legacy)
}

/** The character and its forms from their LPC sheets (`characters/<name>.png`). */
export function lpcShapeshiftCharacterVisual(name: string, forms: readonly string[]): ShapeshiftCreatureVisualDefinition {
    return new ShapeshiftCreatureVisualDefinition(
        SpritesheetCreatureVisualDefinition.character(name),
        forms.map((form) => SpritesheetCreatureVisualDefinition.character(form))
    )
}

/** One texture (the creature's own or a form's) in the chosen visual. */
function textureVisual(texture: string, migration: RigAtlasMigration, choice: CreatureVisualChoice): CreatureVisualDefinition {
    if (choice === "atlas") {
        return migration.kind === "monster"
            ? JsonAtlasCreatureVisualDefinition.monster(texture, RIG_ATLAS_INITIAL_FRAME)
            : JsonAtlasCreatureVisualDefinition.character(texture, RIG_ATLAS_INITIAL_FRAME, migration.legacy)
    }

    if (migration.legacy === "lpc") {
        return migration.kind === "monster" ? SpritesheetCreatureVisualDefinition.monster(texture) : SpritesheetCreatureVisualDefinition.character(texture)
    }
    return migration.kind === "monster" ? SvgSpritesheetCreatureVisualDefinition.monster(texture) : SvgSpritesheetCreatureVisualDefinition.character(texture)
}
