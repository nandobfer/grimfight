/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { MEGUMIN_POSES, MEGUMIN_RIG, MEGUMIN_SKIN } from "../../assets-src/creatures/megumin/megumin.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import { LPC_SPELLCASTER_LEGACY_ROWS } from "../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { LPC_SPELLCASTER_TIMING_REFERENCE, TIMING_REFERENCES } from "./reference.ts"
import type { Point, PoseLibrary, RigDef, SkinDef } from "./types.ts"

/** Which game factory loads the atlas: `JsonAtlasCreatureVisualDefinition.character` or `.monster`. */
export type CreatureRigKind = "character" | "monster"

export interface CreatureRigEntry {
    name: string
    kind: CreatureRigKind
    rig: RigDef
    skin: SkinDef
    poses: PoseLibrary
    /** Directory of the skin sources, relative to the repository root. */
    skinDir: string
    /** Ground contact every frame must keep (feet pivot). */
    feet: Point
    /** Sprite origin the game sets on creatures (`Creature` uses 0.5, 0.75). */
    origin: Point
    /** Output paths relative to public/assets. */
    texturePath: string
    atlasPath: string
    /** Rig portrait (characters only, relative to public/assets); monsters have none. */
    portraitPath?: string
    /** Visual being replaced: the side-by-side preview, the size comparison and the reversal use it. */
    legacy: AtlasLegacyVisual
    /** Timing the clips must keep (loop lengths and impact moments of the legacy visual). */
    timing: ClipTimingReference
    initialFrame: string
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

/** Output and legacy paths of a character atlas (`characters/<name>.{png,json}` next to `<name>.svg`). */
function characterPaths(name: string): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing"> {
    const { texturePath, atlasPath, legacyPath } = rigAtlasPaths({ name, kind: "character", legacy: "svg" })
    return {
        texturePath,
        atlasPath,
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
        legacy: { path: legacyPath, layout: "svg" },
        timing: TIMING_REFERENCES.svg,
    }
}

/**
 * Output and legacy paths of a character that replaced an LPC sheet (`characters/<name>.png`): the
 * atlas is `<name>-rig.{png,json}` (the paths the game reads through `rigAtlasPaths`), so the old
 * sheet stays available for the reversal. `rows` and `timing` carry the class's own animation
 * contract when it does not play the standard LPC rows.
 */
function lpcCharacterPaths(
    name: string,
    contract: { rows?: AtlasLegacyVisual["animations"]; timing: ClipTimingReference } = { timing: TIMING_REFERENCES.lpc }
): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing"> {
    const { texturePath, atlasPath, legacyPath } = rigAtlasPaths({ name, kind: "character", legacy: "lpc" })
    return {
        texturePath,
        atlasPath,
        portraitPath: rigPortraitPath(name),
        legacy: { path: legacyPath, layout: "lpc", ...(contract.rows ? { animations: contract.rows } : {}) },
        timing: contract.timing,
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 */
function monsterPaths(name: string): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "legacy" | "timing"> {
    const { texturePath, atlasPath, legacyPath } = rigAtlasPaths({ name, kind: "monster", legacy: "lpc" })
    return {
        texturePath,
        atlasPath,
        legacy: { path: legacyPath, layout: "lpc" },
        timing: TIMING_REFERENCES.lpc,
    }
}

export const CREATURE_RIGS: readonly CreatureRigEntry[] = [
    {
        name: "dranho",
        kind: "character",
        rig: HUMANOID_RIG,
        skin: DRANHO_SKIN,
        poses: HUMANOID_POSES,
        skinDir: "assets-src/creatures/dranho",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("dranho"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "iago",
        kind: "character",
        rig: IAGO_RIG,
        skin: IAGO_SKIN,
        poses: IAGO_POSES,
        skinDir: "assets-src/creatures/iago",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("iago"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "zombie",
        kind: "monster",
        rig: ZOMBIE_RIG,
        skin: ZOMBIE_SKIN,
        poses: ZOMBIE_POSES,
        skinDir: "assets-src/creatures/zombie",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("zombie"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: SKELETON_SKIN,
        poses: SKELETON_POSES,
        skinDir: "assets-src/creatures/skeleton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "megumin",
        kind: "character",
        rig: MEGUMIN_RIG,
        skin: MEGUMIN_SKIN,
        poses: MEGUMIN_POSES,
        skinDir: "assets-src/creatures/megumin",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // The class plays one spellcast attack and the shoot row as casting (GRI-50).
        ...lpcCharacterPaths("megumin", { rows: LPC_SPELLCASTER_LEGACY_ROWS, timing: LPC_SPELLCASTER_TIMING_REFERENCE }),
        initialFrame: INITIAL_FRAME,
    },
]
