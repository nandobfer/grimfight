/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { JADIS_POSES, JADIS_RIG, JADIS_SKIN } from "../../assets-src/creatures/jadis/jadis.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { rigAtlasFiles, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import { LPC_DEFAULT_ROWS, LPC_SPELLCASTER_ROWS, lpcAnimationRow, type LpcAnimationRow } from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { lpcTimingReference, TIMING_REFERENCES } from "./reference.ts"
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
    return {
        ...rigAtlasFiles({ name, kind: "character", legacy: "svg" }),
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
        legacy: { path: `spritesheets/characters/${name}.svg`, layout: "svg" },
        timing: TIMING_REFERENCES.svg,
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 */
function monsterPaths(name: string): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "legacy" | "timing"> {
    return {
        ...rigAtlasFiles({ name, kind: "monster", legacy: "lpc" }),
        legacy: { path: `spritesheets/monsters/${name}.png`, layout: "lpc" },
        timing: TIMING_REFERENCES.lpc,
    }
}

/**
 * Output and legacy paths of a character that replaced an LPC sheet (`characters/<name>.png`): the
 * atlas is `characters/<name>-rig.{png,json}`, so the old sheet stays for the reversal. `rows` are
 * the rows the character's class plays on that sheet; they set the timing the clips must keep and
 * are written in `meta.legacy` for the preview.
 */
function lpcCharacterPaths(name: string, rows: readonly LpcAnimationRow[]): Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing"> {
    const custom = rows.length !== LPC_DEFAULT_ROWS.length || LPC_DEFAULT_ROWS.some((row) => {
        const candidate = lpcAnimationRow(rows, row.key)
        return !candidate || candidate.startingFrame !== row.startingFrame || candidate.usedFramesPerRow !== row.usedFramesPerRow || candidate.impactFrame !== row.impactFrame
    })
    return {
        ...rigAtlasFiles({ name, kind: "character", legacy: "lpc" }),
        portraitPath: rigPortraitPath(name),
        legacy: { path: `spritesheets/characters/${name}.png`, layout: "lpc", ...(custom ? { animations: rows } : {}) },
        timing: lpcTimingReference(rows),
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
        name: "jadis",
        kind: "character",
        rig: JADIS_RIG,
        skin: JADIS_SKIN,
        poses: JADIS_POSES,
        skinDir: "assets-src/creatures/jadis",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Her class plays the spellcast row for both attacks and the shoot row as its channel.
        ...lpcCharacterPaths("jadis", LPC_SPELLCASTER_ROWS),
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
]
