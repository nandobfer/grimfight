import type { DungeonTheme } from "../Dungeon/DungeonThemeRegistry"
import { dragonStrikes, solarStrikes, voidStrikes, infernalStrikes, funeraryStrikes, ancientStrikes, glacialStrikes, royalStrikes, type BossPattern } from "../../MonsterAttacks/MonsterAttackPatterns"

export { lanes } from "../../MonsterAttacks/MonsterAttackPatterns"

export const patterns: Record<DungeonTheme, BossPattern> = {
    "infernal-throne": infernalStrikes,
    'celestial-temple': solarStrikes,
    'abyssal-void': voidStrikes,
    'dragons-lair': dragonStrikes,
    necropolis: funeraryStrikes,
    "dark-dungeon": royalStrikes,
    "frozen-cathedral": glacialStrikes,
    "forgotten-forest": ancientStrikes,
}
