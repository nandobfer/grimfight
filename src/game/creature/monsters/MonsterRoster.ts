/**
 * Phaser-free roster of the registered monster names. `MonsterRegistry` registers the
 * classes in this order, and pure Adventure rules read the same lists without loading them.
 */
export const monsterNames = [
    "skeleton",
    "slime",
    "zombie",
    "demonic",
    "ice_elemental",
    "glacial_guardian",
    "forest_wolf",
    "forest_spider",
    "ancient_ent",
    "skeleton_king",
    "armored_skeleton",
    "skeleton_archer",
    "skeleton_assassin",
    "skeleton_necromancer",
    "skeleton_drainer",
    "skeleton_pyromancer",
    "skeleton_cryomancer",
    "infernal_brute", "wraith", "archdemon", "lich", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer", 'kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon',
] as const
export type MonsterName = (typeof monsterNames)[number]

/** Themed additions excluded from the legacy draw. Tower catalog versions add them separately. */
export const adventureOnly: ReadonlySet<string> = new Set(["ice_elemental", "glacial_guardian", "forest_wolf", "forest_spider", "ancient_ent", "skeleton_king", "infernal_brute", "wraith", "archdemon", "lich", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer", 'kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon'])

/** Original Tower species shared by all procedural boss pools. */
export const towerMonsters: readonly string[] = monsterNames.filter((name) => !adventureOnly.has(name))

/** The weighted skeletons a Skeleton Necromancer raises (repeats are weights). */
export const skeletonSummons: readonly string[] = [
    "skeleton",
    "skeleton",
    "skeleton_archer",
    "armored_skeleton",
    "skeleton_assassin",
    "skeleton_drainer",
    "skeleton_pyromancer",
    "skeleton_cryomancer",
]
