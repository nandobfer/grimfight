import type { CreatureVisualDefinition } from "./CreatureVisualDefinition"
import { legacyAttackSheet } from "./LegacyAttackSheets"
import { slimeProceduralVisual } from "./SlimeProceduralVisual"
import {
    creatureVisualChoice,
    pageLegacyCreatureVisuals,
    rigAtlasMigration,
    rigAtlasTextures,
    type CreatureVisualChoice,
    type RigAtlasMigration,
} from "./CreatureVisualMigration"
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
    if (!migration && name === "slime") return slimeProceduralVisual()
    if (!migration && legacyAttackSheet(name)) return SpritesheetCreatureVisualDefinition.character(name)
    if (!migration) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)

    // One choice for the creature and all its forms: a Helyna never mixes atlas and LPC textures.
    const choice = creatureVisualChoice(name, legacy)
    const [main, ...forms] = rigAtlasTextures(migration).map((texture) => textureVisual(texture, choice))
    if (!forms.length) return main
    return new ShapeshiftCreatureVisualDefinition(main, forms)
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

/**
 * One texture (the creature's own or a form's, as an entry from `rigAtlasTextures`) in the chosen
 * visual: the rig atlas through the shared `fromMigration` paths, or its legacy sheet.
 */
function textureVisual(texture: RigAtlasMigration, choice: CreatureVisualChoice): CreatureVisualDefinition {
    if (choice === "atlas") return JsonAtlasCreatureVisualDefinition.fromMigration(texture, RIG_ATLAS_INITIAL_FRAME)

    const { name, kind } = texture
    if (texture.legacy === "procedural") return slimeProceduralVisual()
    if (texture.legacy === "lpc") {
        return kind === "monster" ? SpritesheetCreatureVisualDefinition.monster(name) : SpritesheetCreatureVisualDefinition.character(name)
    }
    return kind === "monster" ? SvgSpritesheetCreatureVisualDefinition.monster(name) : SvgSpritesheetCreatureVisualDefinition.character(name)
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
