/** Creatures exported by `pnpm atlas:creatures`: rig, skin, timing reference and output paths. */
import { DEMONIC_POSES, DEMONIC_RIG, DEMONIC_SKIN } from "../../assets-src/creatures/demonic/demonic.skin.ts"
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin.ts"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid.ts"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses.ts"
import { HELYNA_POSES, HELYNA_RIG, HELYNA_SKIN } from "../../assets-src/creatures/helyna/helyna.skin.ts"
import { DRUID_BEAR_POSES, DRUID_BEAR_RIG, DRUID_BEAR_SKIN } from "../../assets-src/creatures/druid_bear/druid_bear.skin.ts"
import { DRUID_CAT_POSES, DRUID_CAT_RIG, DRUID_CAT_SKIN } from "../../assets-src/creatures/druid_cat/druid_cat.skin.ts"
import { QUADRUPED_FEET } from "../../assets-src/creatures/rig/quadruped.ts"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin.ts"
import { ROKMORA_POSES, ROKMORA_RIG, ROKMORA_SKIN } from "../../assets-src/creatures/rokmora/rokmora.skin.ts"
import { JADIS_POSES, JADIS_RIG, JADIS_SKIN } from "../../assets-src/creatures/jadis/jadis.skin.ts"
import { JACROST_FEET, JACROST_POSES, JACROST_RIG, JACROST_SKIN } from "../../assets-src/creatures/jacrost/jacrost.skin.ts"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin.ts"
import { ASSASSIN_POSES, ASSASSIN_RIG, ASSASSIN_SKIN } from "../../assets-src/creatures/skeleton_assassin/skeleton_assassin.skin.ts"
import { SLIME_POSES, SLIME_RIG, SLIME_SKIN, SLIME_FEET } from "../../assets-src/creatures/slime/slime.skin.ts"
import { ARMORED_POSES, ARMORED_RIG, ARMORED_SKIN } from "../../assets-src/creatures/armored_skeleton/armored_skeleton.skin.ts"
import { CRYOMANCER_POSES, CRYOMANCER_SKIN } from "../../assets-src/creatures/skeleton_cryomancer/skeleton_cryomancer.skin.ts"
import { PYROMANCER_POSES, PYROMANCER_SKIN } from "../../assets-src/creatures/skeleton_pyromancer/skeleton_pyromancer.skin.ts"
import { DRAINER_POSES, DRAINER_SKIN } from "../../assets-src/creatures/skeleton_drainer/skeleton_drainer.skin.ts"
import { NECROMANCER_POSES, NECROMANCER_SKIN } from "../../assets-src/creatures/skeleton_necromancer/skeleton_necromancer.skin.ts"
import { ARCHER_POSES, ARCHER_RIG, ARCHER_SKIN } from "../../assets-src/creatures/skeleton_archer/skeleton_archer.skin.ts"
import { MEGUMIN_POSES, MEGUMIN_RIG, MEGUMIN_SKIN } from "../../assets-src/creatures/megumin/megumin.skin.ts"
import { SKELETON_POSES, SKELETON_RIG, SKELETON_SKIN } from "../../assets-src/creatures/skeleton/skeleton.skin.ts"
import { ARTHAS_POSES, ARTHAS_RIG, ARTHAS_SKIN } from "../../assets-src/creatures/arthas/arthas.skin.ts"
import { LALATINA_POSES, LALATINA_RIG, LALATINA_SKIN } from "../../assets-src/creatures/lalatina/lalatina.skin.ts"
import { MAXIMUS_POSES, MAXIMUS_RIG, MAXIMUS_SKIN } from "../../assets-src/creatures/maximus/maximus.skin.ts"
import { MORDRED_POSES, MORDRED_RIG, MORDRED_SKIN } from "../../assets-src/creatures/mordred/mordred.skin.ts"
import { DRACULA_POSES, DRACULA_RIG, DRACULA_SKIN } from "../../assets-src/creatures/dracula/dracula.skin.ts"
import { CHICHI_POSES, CHICHI_RIG, CHICHI_SKIN } from "../../assets-src/creatures/chichi/chichi.skin.ts"
import { FREUD_POSES, FREUD_RIG, FREUD_SKIN } from "../../assets-src/creatures/freud/freud.skin.ts"
import { LIZWAN_POSES, LIZWAN_RIG, LIZWAN_SKIN } from "../../assets-src/creatures/lizwan/lizwan.skin.ts"
import { LAHERCE_POSES, LAHERCE_RIG, LAHERCE_SKIN } from "../../assets-src/creatures/laherce/laherce.skin.ts"
import { ZAIRON_POSES, ZAIRON_RIG, ZAIRON_SKIN } from "../../assets-src/creatures/zairon/zairon.skin.ts"
import { VANIA_POSES, VANIA_RIG, VANIA_SKIN } from "../../assets-src/creatures/vania/vania.skin.ts"
import { FRANK_POSES, FRANK_RIG, FRANK_SKIN } from "../../assets-src/creatures/frank/frank.skin.ts"
import { FRANK_ATTACK_ROWS } from "../../src/game/creature/classes/FrankAttack.ts"
import { RENO_POSES, RENO_RIG, RENO_SKIN } from "../../assets-src/creatures/reno/reno.skin.ts"
import { BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG, BANGUELA_SKIN } from "../../assets-src/creatures/banguela/banguela.skin.ts"
import { YUE_POSES, YUE_RIG, YUE_SKIN } from "../../assets-src/creatures/yue/yue.skin.ts"
import type { FlyingLocomotion } from "./airborne.ts"
import { RUKIA_POSES, RUKIA_RIG, RUKIA_SKIN } from "../../assets-src/creatures/rukia/rukia.skin.ts"
import { YMIR_POSES, YMIR_RIG, YMIR_SKIN } from "../../assets-src/creatures/ymir/ymir.skin.ts"
import { FANDRAL_POSES, FANDRAL_RIG, FANDRAL_SKIN } from "../../assets-src/creatures/fandral/fandral.skin.ts"
import { MELO_POSES, MELO_RIG, MELO_SKIN } from "../../assets-src/creatures/melo/melo.skin.ts"
import { RAGNAROS_POSES, RAGNAROS_RIG, RAGNAROS_SKIN } from "../../assets-src/creatures/ragnaros/ragnaros.skin.ts"
import { STATIKK_POSES, STATIKK_RIG, STATIKK_SKIN } from "../../assets-src/creatures/statikk/statikk.skin.ts"
import { ROBILTON_POSES, ROBILTON_RIG, ROBILTON_SKIN } from "../../assets-src/creatures/robilton/robilton.skin.ts"
import { MELISANDRE_POSES, MELISANDRE_RIG, MELISANDRE_SKIN } from "../../assets-src/creatures/melisandre/melisandre.skin.ts"
import { GROK_POSES, GROK_RIG, GROK_SKIN } from "../../assets-src/creatures/grok/grok.skin.ts"
import { CLOVER_POSES, CLOVER_RIG, CLOVER_SKIN } from "../../assets-src/creatures/clover/clover.skin.ts"
import { SAULO_POSES, SAULO_RIG, SAULO_SKIN } from "../../assets-src/creatures/saulo/saulo.skin.ts"
import { SILVIA_POSES, SILVIA_RIG, SILVIA_SKIN } from "../../assets-src/creatures/silvia/silvia.skin.ts"
import { NALA_POSES, NALA_RIG, NALA_SKIN } from "../../assets-src/creatures/nala/nala.skin.ts"
import { MARICURI_POSES, MARICURI_RIG, MARICURI_SKIN } from "../../assets-src/creatures/maricuri/maricuri.skin.ts"
import { EDNO_POSES, EDNO_RIG, EDNO_SKIN } from "../../assets-src/creatures/edno/edno.skin.ts"
import { LUCIO_POSES, LUCIO_RIG, LUCIO_SKIN } from "../../assets-src/creatures/lucio/lucio.skin.ts"
import { ANTONIO_POSES, ANTONIO_RIG, ANTONIO_SKIN } from "../../assets-src/creatures/antonio/antonio.skin.ts"
import { SORITA_POSES, SORITA_RIG, SORITA_SKIN } from "../../assets-src/creatures/sorita/sorita.skin.ts"
import { RODOLFO_POSES, RODOLFO_RIG, RODOLFO_SKIN } from "../../assets-src/creatures/rodolfo/rodolfo.skin.ts"
import { rigAtlasPaths, rigPortraitPath, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration.ts"
import { ARTHAS_ATTACK_SHEET, FREUD_ATTACK_SHEET, LALATINA_ATTACK_SHEET, STATIKK_ATTACK_SHEET, type LegacyAttackSheet } from "../../src/game/creature/visual/LegacyAttackSheets.ts"
import { RENO_LEGACY_ATTACK_ROWS } from "../../src/game/creature/visual/LegacyClassAttacks.ts"
import type { AtlasLegacyVisual } from "./atlasJson.ts"
import type { ClipTimingReference } from "./clips.ts"
import { legacyAttackTimingReference, LPC_SPELLCASTER_TIMING_REFERENCE, lpcTimingReference, TIMING_REFERENCES, type LegacyLayout } from "./reference.ts"
import { LPC_SHOOT_ATTACK_ROWS, VANIA_ATTACK_ROWS, type LpcAttackRows } from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING } from "../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import type { Point, PoseLibrary, RigAction, RigDef, SkinDef } from "./types.ts"

/** Output directory and legacy layout mapping used by `rigAtlasPaths`. */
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
    /** Form textures exported for this creature (GRI-56: Helyna's bear and jaguar), each an entry with `formOf`. */
    forms?: readonly string[]
    /**
     * Pixels an action may paint past the 64x64 frame on every side (overflow, GRI-57): a swing
     * wider than the creature. The logical frame (origin, feet, Arcade body) does not change.
     */
    drawMargins?: Partial<Record<RigAction, number>>
    /** Larger attack sheet the legacy class plays (`LegacyAttackSheets`): timing, preview and inventory. */
    legacyAttack?: LegacyAttackSheet
    /** Always in the air (GRI-59): the shadow stays on the feet pivot and the body above it. Absent: on its feet. */
    locomotion?: FlyingLocomotion
}

export const RIG_SUPERSAMPLE = 4
const CREATURE_ORIGIN: Point = { x: 0.5, y: 0.75 }
const INITIAL_FRAME = "idle_down_0"

type EntryPaths = Pick<CreatureRigEntry, "texturePath" | "atlasPath" | "portraitPath" | "legacy" | "timing" | "legacyAttack">

/** Atlas and legacy paths from `rigAtlasPaths`, the same function the game loads them with. */
function migrationPaths(name: string, kind: CreatureRigKind, layout: LegacyLayout, attacks?: LpcAttackRows): Omit<EntryPaths, "portraitPath"> {
    const paths = rigAtlasPaths({ name, kind, legacy: layout })
    return {
        texturePath: paths.texturePath,
        atlasPath: paths.atlasPath,
        legacy: layout === "procedural" ? { layout } : { path: paths.legacyPath!, layout, ...(attacks ? { attacks } : {}) },
        timing: attacks ? lpcTimingReference(attacks) : TIMING_REFERENCES[layout],
    }
}

/**
 * Paths of a character atlas: `characters/<name>.{png,json}` next to a legacy `<name>.svg`, or
 * `characters/<name>-rig.{png,json}` next to a legacy LPC `<name>.png` (never overwritten).
 * `attacks` names the LPC rows the class plays as its attacks when they are not the default ones
 * (Laherce shoots on the bow row).
 */
function characterPaths(name: string, layout: LegacyLayout = "svg", options: { attacks?: LpcAttackRows } = {}): EntryPaths {
    return {
        ...migrationPaths(name, "character", layout, options.attacks),
        // Same path the game resolves; the legacy `portraits/<name>.webp` stays for the reversal.
        portraitPath: rigPortraitPath(name),
    }
}

/** Legacy attack sheet as the atlas JSON names it (`meta.legacy.attack`), for the preview. */
function atlasLegacyAttack(sheet: LegacyAttackSheet): NonNullable<AtlasLegacyVisual["attack"]> {
    const { path, frameSize, action, startingFrame, usedFramesPerRow, totalFramesPerRow, impactFrame, origin, rows } = sheet
    return {
        path, frameSize, action, startingFrame, usedFramesPerRow, totalFramesPerRow, impactFrame, origin: { ...origin },
        // Only a sheet with a row per attack names them, so the single-row atlases keep their JSON.
        ...(rows ? { rows: { attacking1: { ...rows.attacking1 }, attacking2: { ...rows.attacking2 } } } : {}),
    }
}

/**
 * Paths of an LPC character atlas whose class attacks from a larger sheet of its own (GRI-57
 * pattern): the same paths as `characterPaths(name, "lpc")`, with that sheet in `meta.legacy.attack`
 * and its impact moment kept by both attacks.
 */
function lpcCharacterPaths(name: string, attack: LegacyAttackSheet): EntryPaths {
    const paths = characterPaths(name, "lpc")
    return {
        ...paths,
        legacy: { ...paths.legacy, attack: atlasLegacyAttack(attack) },
        timing: legacyAttackTimingReference(TIMING_REFERENCES.lpc, attack),
        legacyAttack: attack,
    }
}

/**
 * Megumin plays one spellcast attack instead of the two LPC attacks (`attacks` names that row for
 * both) and her casting loop keeps the shoot-row cycle: her timing reference carries both (GRI-50).
 */
function spellcasterCharacterPaths(name: string): EntryPaths {
    const paths = migrationPaths(name, "character", "lpc", LPC_SPELLCASTER_ATTACK_ROWS)
    return {
        ...paths,
        // The preview shows the shoot row the class extracts as casting (`meta.legacy.casting`).
        legacy: { ...paths.legacy, casting: LPC_SPELLCASTER_CASTING },
        portraitPath: rigPortraitPath(name),
        timing: LPC_SPELLCASTER_TIMING_REFERENCE,
    }
}

/**
 * Output and legacy paths of a monster atlas. Legacy monsters are LPC PNGs named `<name>.png`, so
 * the atlas is written as `<name>-rig.{png,json}` and the old sheet stays available for reversal.
 * `attacks` names the LPC rows the class plays as its attacks when they are not the default ones:
 * the clips then keep the impact of those rows and the preview shows them on the legacy side.
 */
/**
 * The migration an exported atlas was written for (name, kind and replaced layout), read from the
 * entry itself. An atlas stays exported (and in the preview) when its creature is removed from
 * `RIG_ATLAS_MIGRATIONS` to revert it in the game, so its paths never depend on that list.
 */
export function exportedRigMigration(entry: Pick<CreatureRigEntry, "name" | "kind" | "legacy" | "forms">): RigAtlasMigration {
    return { name: entry.name, kind: entry.kind, legacy: entry.legacy.layout, ...(entry.forms ? { forms: entry.forms } : {}) }
}

function monsterPaths(name: string, options: { attacks?: LpcAttackRows } | { layout: "procedural" } = {}): Omit<EntryPaths, "portraitPath"> {
    if ("layout" in options) return migrationPaths(name, "monster", options.layout)
    return migrationPaths(name, "monster", "lpc", options.attacks)
}

/** Margin of the attack overflow: the drawing area is the frame plus one frame around it (192x192). */
const ATTACK_OVERFLOW = 64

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
        name: "jacrost",
        kind: "character",
        rig: JACROST_RIG,
        skin: JACROST_SKIN,
        poses: JACROST_POSES,
        skinDir: "assets-src/creatures/jacrost",
        // Two pixels lower than the other humanoids: the shadow center of `jacrost.svg`.
        feet: JACROST_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("jacrost"),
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
        // Her class plays the spellcast row for both attacks and the shoot row as its channel (like Megumin).
        ...spellcasterCharacterPaths("jadis"),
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
        name: "demonic",
        kind: "monster",
        rig: DEMONIC_RIG,
        skin: DEMONIC_SKIN,
        poses: DEMONIC_POSES,
        skinDir: "assets-src/creatures/demonic",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // The class throws both attacks from the LPC shooting row: the atlas keeps that impact.
        ...monsterPaths("demonic", { attacks: LPC_SHOOT_ATTACK_ROWS }),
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
        name: "arthas",
        kind: "character",
        rig: ARTHAS_RIG,
        skin: ARTHAS_SKIN,
        poses: ARTHAS_POSES,
        skinDir: "assets-src/creatures/arthas",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...lpcCharacterPaths("arthas", ARTHAS_ATTACK_SHEET),
        initialFrame: INITIAL_FRAME,
        // The frost swing reaches well past the creature, as the legacy 192x192 attack sheet did. Owner decision
        // (GRI-90, D2): Frostmourne raised over his head in the casting loop paints past the frame too.
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW, casting: ATTACK_OVERFLOW },
    },
    {
        name: "lalatina",
        kind: "character",
        rig: LALATINA_RIG,
        skin: LALATINA_SKIN,
        poses: LALATINA_POSES,
        skinDir: "assets-src/creatures/lalatina",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...lpcCharacterPaths("lalatina", LALATINA_ATTACK_SHEET),
        initialFrame: INITIAL_FRAME,
        // Her golden sword trails reach well past the creature, as the legacy 192x192 attack sheet did.
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {
        name: "maximus",
        kind: "character",
        rig: MAXIMUS_RIG,
        skin: MAXIMUS_SKIN,
        poses: MAXIMUS_POSES,
        skinDir: "assets-src/creatures/maximus",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("maximus", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "mordred",
        kind: "character",
        rig: MORDRED_RIG,
        skin: MORDRED_SKIN,
        poses: MORDRED_POSES,
        skinDir: "assets-src/creatures/mordred",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("mordred", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "dracula",
        kind: "character",
        rig: DRACULA_RIG,
        skin: DRACULA_SKIN,
        poses: DRACULA_POSES,
        skinDir: "assets-src/creatures/dracula",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("dracula", "lpc"),
        initialFrame: INITIAL_FRAME,
    },    {
        name: "laherce",
        kind: "character",
        rig: LAHERCE_RIG,
        skin: LAHERCE_SKIN,
        poses: LAHERCE_POSES,
        skinDir: "assets-src/creatures/laherce",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Archer shoots both attacks from the LPC bow row: the atlas keeps that impact.
        ...characterPaths("laherce", "lpc", { attacks: LPC_SHOOT_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "vania",
        kind: "character",
        rig: VANIA_RIG,
        skin: VANIA_SKIN,
        poses: VANIA_POSES,
        skinDir: "assets-src/creatures/vania",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Both attacks play the LPC thrust row (the crossbow): the atlas keeps that impact (GRI-58).
        ...characterPaths("vania", "lpc", { attacks: VANIA_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "frank",
        kind: "character",
        rig: FRANK_RIG,
        skin: FRANK_SKIN,
        poses: FRANK_POSES,
        skinDir: "assets-src/creatures/frank",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Both attacks play the LPC thrust row, landing on its sixth frame: the atlas keeps that impact (GRI-60).
        ...characterPaths("frank", "lpc", { attacks: FRANK_ATTACK_ROWS }),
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
        ...spellcasterCharacterPaths("megumin"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "zairon",
        kind: "character",
        rig: ZAIRON_RIG,
        skin: ZAIRON_SKIN,
        poses: ZAIRON_POSES,
        skinDir: "assets-src/creatures/zairon",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("zairon", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "lizwan",
        kind: "character",
        rig: LIZWAN_RIG,
        skin: LIZWAN_SKIN,
        poses: LIZWAN_POSES,
        skinDir: "assets-src/creatures/lizwan",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("lizwan", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "chichi",
        kind: "character",
        rig: CHICHI_RIG,
        skin: CHICHI_SKIN,
        poses: CHICHI_POSES,
        skinDir: "assets-src/creatures/chichi",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("chichi", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "reno",
        kind: "character",
        rig: RENO_RIG,
        skin: RENO_SKIN,
        poses: RENO_POSES,
        skinDir: "assets-src/creatures/reno",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // The class plays a single punch row on its LPC sheet: both rig shots keep its impact (GRI-61).
        ...characterPaths("reno", "lpc", { attacks: RENO_LEGACY_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "banguela",
        kind: "character",
        rig: BANGUELA_RIG,
        skin: BANGUELA_SKIN,
        poses: BANGUELA_POSES,
        skinDir: "assets-src/creatures/banguela",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Same legacy contract as Megumin: one spellcast attack and the shoot row as casting (GRI-59).
        ...spellcasterCharacterPaths("banguela"),
        // A small dragon, always flying.
        locomotion: BANGUELA_HOVER,
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "rukia",
        kind: "character",
        rig: RUKIA_RIG,
        skin: RUKIA_SKIN,
        poses: RUKIA_POSES,
        skinDir: "assets-src/creatures/rukia",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // The atlas is `characters/rukia-rig.*`; the LPC `characters/rukia.png` stays for the reversal.
        ...characterPaths("rukia", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "ymir",
        kind: "character",
        rig: YMIR_RIG,
        skin: YMIR_SKIN,
        poses: YMIR_POSES,
        skinDir: "assets-src/creatures/ymir",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("ymir", "lpc"),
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
        ...characterPaths("helyna", "lpc"),
        initialFrame: INITIAL_FRAME,
        forms: ["druid_bear", "druid_cat"],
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
        // Forms follow the creature: same LPC paths rule, no portrait of their own.
        ...migrationPaths(form.name, "character", "lpc"),
        initialFrame: INITIAL_FRAME,
    })),
    {
        name: "rokmora",
        kind: "character",
        rig: ROKMORA_RIG,
        skin: ROKMORA_SKIN,
        poses: ROKMORA_POSES,
        skinDir: "assets-src/creatures/rokmora",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Standard SVG sheet: the atlas sits next to rokmora.svg and keeps its timing (GRI-70).
        ...characterPaths("rokmora"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "yue",
        kind: "character",
        rig: YUE_RIG,
        skin: YUE_SKIN,
        poses: YUE_POSES,
        skinDir: "assets-src/creatures/yue",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces the standard SVG: `characters/yue.{png,json}` next to `yue.svg` (GRI-72).
        ...characterPaths("yue"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "melo",
        kind: "character",
        rig: MELO_RIG,
        skin: MELO_SKIN,
        poses: MELO_POSES,
        skinDir: "assets-src/creatures/melo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // The class plays one spellcast attack and the shoot row as casting, like Megumin (GRI-67).
        ...spellcasterCharacterPaths("melo"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "ragnaros",
        kind: "character",
        rig: RAGNAROS_RIG,
        skin: RAGNAROS_SKIN,
        poses: RAGNAROS_POSES,
        skinDir: "assets-src/creatures/ragnaros",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // A legless lava colossus replacing ragnaros.svg: the atlas is `characters/ragnaros.*` next to it.
        ...characterPaths("ragnaros"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "freud",
        kind: "character",
        rig: FREUD_RIG,
        skin: FREUD_SKIN,
        poses: FREUD_POSES,
        skinDir: "assets-src/creatures/freud",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Two rows of the 128x128 legacy sheet, each attack with its own row and impact (GRI-68).
        ...lpcCharacterPaths("freud", FREUD_ATTACK_SHEET),
        initialFrame: INITIAL_FRAME,
        // Margins of the GRI-57 standard for large legacy attack sheets; the dagger throw fits inside the frame.
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {
        // GRI-69: the fire cat of the Druid of the Flame, on the quadruped rig (SVG legacy sheet kept for the reversal).
        name: "fandral",
        kind: "character",
        rig: FANDRAL_RIG,
        skin: FANDRAL_SKIN,
        poses: FANDRAL_POSES,
        skinDir: "assets-src/creatures/fandral",
        feet: QUADRUPED_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("fandral"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "statikk",
        kind: "character",
        rig: STATIKK_RIG,
        skin: STATIKK_SKIN,
        poses: STATIKK_POSES,
        skinDir: "assets-src/creatures/statikk",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Two rows of the 128x128 legacy sheet, each attack with its own row and impact (GRI-55).
        ...lpcCharacterPaths("statikk", STATIKK_ATTACK_SHEET),
        initialFrame: INITIAL_FRAME,
        // The golden slash arcs reach past the frame (GRI-57 standard for large legacy attack sheets).
        drawMargins: { attacking1: ATTACK_OVERFLOW, attacking2: ATTACK_OVERFLOW },
    },
    {
        name: "robilton",
        kind: "character",
        rig: ROBILTON_RIG,
        skin: ROBILTON_SKIN,
        poses: ROBILTON_POSES,
        skinDir: "assets-src/creatures/robilton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Standard SVG sheet: the atlas is `characters/robilton.{png,json}` next to robilton.svg (GRI-75).
        ...characterPaths("robilton"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "melisandre",
        kind: "character",
        rig: MELISANDRE_RIG,
        skin: MELISANDRE_SKIN,
        poses: MELISANDRE_POSES,
        skinDir: "assets-src/creatures/melisandre",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces the standard SVG: `characters/melisandre.{png,json}` next to `melisandre.svg` (GRI-74).
        ...characterPaths("melisandre"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "grok",
        kind: "character",
        rig: GROK_RIG,
        skin: GROK_SKIN,
        poses: GROK_POSES,
        skinDir: "assets-src/creatures/grok",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Standard LPC rows: the atlas is `characters/grok-rig.*`; the LPC `characters/grok.png` stays for the reversal (GRI-54).
        ...characterPaths("grok", "lpc"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "clover",
        kind: "character",
        rig: CLOVER_RIG,
        skin: CLOVER_SKIN,
        poses: CLOVER_POSES,
        skinDir: "assets-src/creatures/clover",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces the standard SVG: `characters/clover.{png,json}` next to `clover.svg` (GRI-77). The
        // greatsword is scaled so every swing stays inside the frame: no draw margins.
        ...characterPaths("clover"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "saulo",
        kind: "character",
        rig: SAULO_RIG,
        skin: SAULO_SKIN,
        poses: SAULO_POSES,
        skinDir: "assets-src/creatures/saulo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("saulo"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "silvia",
        kind: "character",
        rig: SILVIA_RIG,
        skin: SILVIA_SKIN,
        poses: SILVIA_POSES,
        skinDir: "assets-src/creatures/silvia",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces silvia.svg: the atlas is `characters/silvia.*` next to it (GRI-76).
        ...characterPaths("silvia"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "nala",
        kind: "character",
        rig: NALA_RIG,
        skin: NALA_SKIN,
        poses: NALA_POSES,
        skinDir: "assets-src/creatures/nala",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // A legless naga archer replacing nala.svg: the atlas is `characters/nala.*` next to it (GRI-80).
        ...characterPaths("nala"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "maricuri",
        kind: "character",
        rig: MARICURI_RIG,
        skin: MARICURI_SKIN,
        poses: MARICURI_POSES,
        skinDir: "assets-src/creatures/maricuri",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("maricuri"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "edno",
        kind: "character",
        rig: EDNO_RIG,
        skin: EDNO_SKIN,
        poses: EDNO_POSES,
        skinDir: "assets-src/creatures/edno",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("edno"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "lucio",
        kind: "character",
        rig: LUCIO_RIG,
        skin: LUCIO_SKIN,
        poses: LUCIO_POSES,
        skinDir: "assets-src/creatures/lucio",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        // Replaces the standard SVG: `characters/lucio.{png,json}` next to `lucio.svg` (GRI-79).
        ...characterPaths("lucio"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "antonio",
        kind: "character",
        rig: ANTONIO_RIG,
        skin: ANTONIO_SKIN,
        poses: ANTONIO_POSES,
        skinDir: "assets-src/creatures/antonio",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("antonio"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "sorita",
        kind: "character",
        rig: SORITA_RIG,
        skin: SORITA_SKIN,
        poses: SORITA_POSES,
        skinDir: "assets-src/creatures/sorita",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("sorita"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "rodolfo",
        kind: "character",
        rig: RODOLFO_RIG,
        skin: RODOLFO_SKIN,
        poses: RODOLFO_POSES,
        skinDir: "assets-src/creatures/rodolfo",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...characterPaths("rodolfo"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "slime",
        kind: "monster",
        rig: SLIME_RIG,
        skin: SLIME_SKIN,
        poses: SLIME_POSES,
        skinDir: "assets-src/creatures/slime",
        feet: SLIME_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("slime", { layout: "procedural" }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_cryomancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: CRYOMANCER_SKIN,
        poses: CRYOMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_cryomancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_cryomancer", { attacks: LPC_SPELLCASTER_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_assassin",
        kind: "monster",
        rig: ASSASSIN_RIG,
        skin: ASSASSIN_SKIN,
        poses: ASSASSIN_POSES,
        skinDir: "assets-src/creatures/skeleton_assassin",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_assassin"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_pyromancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: PYROMANCER_SKIN,
        poses: PYROMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_pyromancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_pyromancer", { attacks: LPC_SPELLCASTER_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "armored_skeleton",
        kind: "monster",
        rig: ARMORED_RIG,
        skin: ARMORED_SKIN,
        poses: ARMORED_POSES,
        skinDir: "assets-src/creatures/armored_skeleton",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("armored_skeleton"),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_drainer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: DRAINER_SKIN,
        poses: DRAINER_POSES,
        skinDir: "assets-src/creatures/skeleton_drainer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_drainer", { attacks: LPC_SPELLCASTER_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_necromancer",
        kind: "monster",
        rig: SKELETON_RIG,
        skin: NECROMANCER_SKIN,
        poses: NECROMANCER_POSES,
        skinDir: "assets-src/creatures/skeleton_necromancer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_necromancer", { attacks: LPC_SPELLCASTER_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
    {
        name: "skeleton_archer",
        kind: "monster",
        rig: ARCHER_RIG,
        skin: ARCHER_SKIN,
        poses: ARCHER_POSES,
        skinDir: "assets-src/creatures/skeleton_archer",
        feet: HUMANOID_FEET,
        origin: CREATURE_ORIGIN,
        ...monsterPaths("skeleton_archer", { attacks: LPC_SHOOT_ATTACK_ROWS }),
        initialFrame: INITIAL_FRAME,
    },
]
