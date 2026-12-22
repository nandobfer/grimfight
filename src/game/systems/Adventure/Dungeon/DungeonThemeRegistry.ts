import { themes } from "../../Arena/ArenaThemeRegistry"
export const dungeons = {
    'dragons-lair': {
        ambient: 0x976e5a, fallback: 0xffba59, boss: 'elder_dragon', title: 'Dragão Ancião',
        family: ['kobold_raider', 'drake', 'kobold_bomber'],
    },
    "celestial-temple": {
        ambient: 0xaba4a0, fallback: 0xffedc1, boss: "seraph", title: "Serafim",
        family: ["celestial_sentinel", "solar_construct"],
    },
    "abyssal-void": {
        ambient: 0x766397, fallback: 0xb7eaff, boss: "devourer", title: "Devorador",
        family: ["abyssal_crawler", "void_watcher", "slime"],
    },
    "infernal-throne": {
        ambient: 0xa26960, fallback: 0xffcd9e, boss: "archdemon", title: "Arquidemônio",
        family: ["infernal_brute", "demonic", "skeleton_pyromancer"],
    },
    necropolis: {
        ambient: 0x587b83, fallback: 0xbdeedf, boss: "lich", title: "Lich",
        family: ["skeleton", "skeleton_necromancer", "zombie", "wraith"],
    },
    "dark-dungeon": {
        ambient: 0x676880,
        fallback: 0xb9bace,
        boss: "skeleton_king",
        title: "Rei Esqueleto",
        family: ["skeleton", "skeleton_archer", "zombie", "armored_skeleton"],
    },
    "frozen-cathedral": {
        ambient: 0x6686a8,
        fallback: 0xc3e5ff,
        boss: "glacial_guardian",
        title: "Guardião Glacial",
        family: ["ice_elemental", "skeleton_cryomancer"],
    },
    "forgotten-forest": {
        ambient: 0x788665,
        fallback: 0xd8e8b2,
        boss: "ancient_ent",
        title: "Ent Ancestral",
        family: ["forest_wolf", "forest_spider"],
    },
}
export type DungeonTheme = keyof typeof dungeons
export const dungeonChoices = themes.filter((t): t is Extract<typeof t, { id: DungeonTheme }> =>
    Object.prototype.hasOwnProperty.call(dungeons, t.id),
)
export const dungeonLabel = (id: DungeonTheme) => dungeonChoices.find((t) => t.id === id)!.label
