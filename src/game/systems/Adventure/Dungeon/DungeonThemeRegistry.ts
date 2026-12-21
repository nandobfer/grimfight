import { themes } from "../../Arena/ArenaThemeRegistry"
export const dungeons = {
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
