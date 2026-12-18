import { exportedRigMigration, type CreatureRigEntry } from "../../scripts/creature-rig/creatures"
import { rigAtlasPaths, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"

/**
 * Consistency between the exported atlases (`CREATURE_RIGS`) and the creatures that play them in the
 * game (`RIG_ATLAS_MIGRATIONS`). An active migration needs its exported atlas, with the same kind and
 * replaced layout. An exported atlas whose creature was reverted for good (entry removed from the
 * list) stays valid: its paths come from the entry itself and never land on the legacy file.
 */
export function rigCatalogProblems(rigs: readonly CreatureRigEntry[], migrations: readonly RigAtlasMigration[]): string[] {
    const problems: string[] = []
    for (const migration of migrations) {
        const entry = rigs.find((rig) => rig.name === migration.name)
        if (!entry) problems.push(`${migration.name}: migrated in the game but no atlas is exported`)
        else if (JSON.stringify(exportedRigMigration(entry)) !== JSON.stringify(migration)) {
            problems.push(`${migration.name}: exported as ${JSON.stringify(exportedRigMigration(entry))}, migrated as ${JSON.stringify(migration)}`)
        }
    }
    for (const entry of rigs) {
        const paths = rigAtlasPaths(exportedRigMigration(entry))
        if (entry.texturePath !== paths.texturePath || entry.atlasPath !== paths.atlasPath || entry.legacy.path !== paths.legacyPath) {
            problems.push(`${entry.name}: written to ${entry.texturePath} / ${entry.atlasPath} (legacy ${entry.legacy.path}), loaded from ${paths.texturePath} / ${paths.atlasPath} (legacy ${paths.legacyPath})`)
        }
        if (entry.legacy.path && [entry.texturePath, entry.atlasPath].includes(entry.legacy.path)) problems.push(`${entry.name}: the atlas overwrites its legacy visual ${entry.legacy.path}`)
    }
    return problems
}
