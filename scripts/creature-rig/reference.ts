import type { ClipTimingReference } from "./clips.ts"

export const RIG_FRAME_SIZE = 64
export const SLIME_ATLAS_BUDGET_BYTES = 300_000

/** Fixed seconds per loop and release fractions, independent of the authored poses and holds. */
function timing(attacking1: number, attacking2 = attacking1, casting = 7 / 8): ClipTimingReference {
    return { cycles: { idle: 2 / 3, walking: 9 / 10, casting }, impactFractions: { attacking1, attacking2 } }
}

export const RIG_TIMING = {
    standard: timing(1 / 2),
    melee: timing(1 / 2, 2 / 3),
    kirido: timing(.5,.5,.35),
    serginho: timing(.5,.5,.35),
    godric: timing(1 / 2, 2 / 3, .35),
    spellcaster: timing(5 / 6, 5 / 6, 13 / 14),
    skeletonCast: timing(5 / 6),
    shot: timing(8 / 13),
    swing: timing(3 / 5),
    strike: timing(5 / 8),
    doubleSlash: timing(1 / 3, 2 / 5),
} as const

/** Independently recorded playback contracts. Each tuple is [frame count, fps, one-based impact]. */
export type RigTickContract = readonly [number, number, number | null]
export const RIG_ACTION_ORDER = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const profiles: [string[], RigTickContract[]][] = [
    [["kirido","kirido_dual"], [[4,6,null],[9,10,null],[8,12,5],[8,12,5],[7,20,null]]],
    [["serginho","serginho_assimilated"], [[4,6,null],[9,10,null],[8,12,5],[8,12,5],[7,20,null]]],
    [["godric","godric_fervor"], [[4,6,null],[9,10,null],[8,10,5],[6,10,5],[7,20,null]]],
    [["dranho", "iago", "jacrost", "neryssa", "rokmora", "yue", "robilton", "melisandre", "saulo", "lucio"], [[4, 6, null], [9, 10, null], [8, 12, 5], [6, 12, 4], [7, 8, null]]],
    [["jadis", "banguela"], [[4, 6, null], [9, 10, null], [18, 18, 16], [18, 18, 16], [13, 14, null]]],
    [['filomena', 'filomena_huntress', 'filomena_predator', 'filomena_queen'], [[4,6,null],[9,10,null],[8,10,5],[6,10,5],[7,8,null]]],
    [['ice_elemental', 'glacial_guardian', 'forest_wolf', 'forest_spider', 'ancient_ent', 'infernal_brute', 'wraith', 'archdemon', 'lich', "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer", 'kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon', 'skeleton_king'], [[4, 6, null], [9, 10, null], [8, 10, 5], [6, 10, 5], [7, 8, null]]],
    [['silvano', 'pastor_bear', 'pastor_wolf', 'pastor_raven', "zombie", "skeleton", "maximus", "mordred", "dracula", "lizwan", "chichi", "rukia", "ymir", "luna", "luna_warrior", "luna_huntress", "helyna", "druid_bear", "druid_cat", "grok", "skeleton_assassin", "armored_skeleton"], [[4, 6, null], [9, 10, null], [8, 10, 5], [6, 10, 5], [7, 8, null]]],
    [["demonic", "laherce"], [[4, 6, null], [9, 10, null], [13, 13, 9], [13, 13, 9], [7, 8, null]]],
    [["arthas", "lalatina"], [[2, 3, null], [9, 10, null], [10, 12, 7], [10, 12, 7], [7, 8, null]]],
    [["vania", "cassio"], [[4, 6, null], [9, 10, null], [8, 9, 6], [8, 9, 6], [7, 8, null]]],
    [["frank"], [[4, 6, null], [9, 10, null], [8, 10, 6], [8, 10, 6], [7, 8, null]]],
    [["megumin", "melo"], [[4, 6, null], [9, 10, null], [12, 12, 11], [12, 12, 11], [7, 7.538461538461538, null]]],
    [["zairon"], [[4, 6, null], [9, 10, null], [8, 12, 5], [6, 12, 5], [7, 8, null]]],
    [["reno"], [[4, 6, null], [9, 10, null], [16, 16, 11], [16, 16, 11], [7, 8, null]]],
    [["ragnaros", "clover", "silvia", "nala", "maricuri", "edno", "uriel", "antonio", "bolor", "abel", "sorita", "rodolfo"], [[2, 3, null], [9, 10, null], [8, 12, 5], [6, 12, 4], [7, 8, null]]],
    [["freud", "statikk"], [[2, 3, null], [9, 10, null], [6, 12, 3], [5, 12, 3], [7, 8, null]]],
    [["fandral"], [[6, 9, null], [9, 10, null], [8, 9, 5], [6, 7, 4], [7, 8, null]]],
    [["slime","remulo"], [[2, 3, null], [9, 10, null], [8, 9, 5], [6, 7, 4], [7, 8, null]]],
    [["skeleton_cryomancer", "skeleton_drainer", "skeleton_necromancer"], [[4, 6, null], [9, 10, null], [6, 7, 6], [6, 7, 6], [7, 8, null]]],
    [["skeleton_pyromancer"], [[4, 6, null], [9, 10, null], [12, 14, 11], [12, 14, 11], [7, 8, null]]],
    [["skeleton_archer"], [[4, 6, null], [9, 10, null], [13, 14, 9], [13, 14, 9], [7, 8, null]]],
]
export const RIG_PLAYBACK = new Map(profiles.flatMap(([names, clips]) => names.map(name => [name, clips] as const)))
