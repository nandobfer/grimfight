/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { HELYNA_POSES, HELYNA_RIG, HELYNA_SKIN } from "../../assets-src/creatures/helyna/helyna.skin.ts"
import { DRUID_BEAR_POSES, DRUID_BEAR_RIG, DRUID_BEAR_SKIN } from "../../assets-src/creatures/druid_bear/druid_bear.skin.ts"
import { DRUID_CAT_POSES, DRUID_CAT_RIG, DRUID_CAT_SKIN } from "../../assets-src/creatures/druid_cat/druid_cat.skin.ts"
import { QUADRUPED_FEET } from "../../assets-src/creatures/rig/quadruped.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { legacyVisualPath, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { TIMING_REFERENCES } from "./reference.ts"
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
    /** A form texture of this migrated creature (GRI-56): it follows the creature's choice and has no portrait. */
    formOf?: string
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

type EntryPaths = Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing">

/** Output and legacy paths of a character atlas (`characters/<name>.{png,json}` next to `<name>.svg`). */
function characterPaths(name: string): EntryPaths {
    return {
        ...rigAtlasPaths(name, "character", "svg"),
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
        legacy: { path: legacyVisualPath(name, "character", "svg"), layout: "svg" },
        timing: TIMING_REFERENCES.svg,
    }
}

/**
 * Output and legacy paths of a character atlas replacing an LPC sheet (GRI-56). The sheet is
 * `characters/<name>.png`, so the atlas is `characters/<name>-rig.{png,json}` and the sheet stays
 * for the reversal. A form texture (`druid_bear`) has no portrait: only the character does.
 */
function lpcCharacterPaths(name: string, options: { portrait: boolean }): EntryPaths {
    return {
        ...rigAtlasPaths(name, "character", "lpc"),
        ...(options.portrait ? { portraitPath: rigPortraitPath(name) } : {}),
        legacy: { path: legacyVisualPath(name, "character", "lpc"), layout: "lpc" },
        timing: TIMING_REFERENCES.lpc,
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 */
function monsterPaths(name: string): EntryPaths {
    return {
        ...rigAtlasPaths(name, "monster", "lpc"),
        legacy: { path: legacyVisualPath(name, "monster", "lpc"), layout: "lpc" },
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
        name: "helyna",
        kind: "character",
        rig: HELYNA_RIG,
        skin: HELYNA_SKIN,
        poses: HELYNA_POSES,
        skinDir: "assets-src/creatures/helyna",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...lpcCharacterPaths("helyna", { portrait: true }),
        initialFrame: INITIAL_FRAME,
    },
    ...[
        { name: "druid_bear", rig: DRUID_BEAR_RIG, skin: DRUID_BEAR_SKIN, poses: DRUID_BEAR_POSES },
        { name: "druid_cat", rig: DRUID_CAT_RIG, skin: DRUID_CAT_SKIN, poses: DRUID_CAT_POSES },
    ].map((form): CreatureRigEntry => ({
        ...form,
        kind: "character",
        formOf: "helyna",
        skinDir: `assets-src/creatures/${form.name}`,
        feet: QUADRUPED_FEET,
        origin: CREATURE_ORIGIN,
        ...lpcCharacterPaths(form.name, { portrait: false }),
        initialFrame: INITIAL_FRAME,
    })),
]
