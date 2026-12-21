import type { DungeonTheme } from "../Dungeon/DungeonThemeRegistry"
import { ancientStrikes, glacialStrikes, royalStrikes, type BossPattern } from "../../MonsterAttacks/MonsterAttackPatterns"

export { lanes } from "../../MonsterAttacks/MonsterAttackPatterns"

export const patterns: Record<DungeonTheme, BossPattern> = {
    "dark-dungeon": royalStrikes,
    "frozen-cathedral": glacialStrikes,
    "forgotten-forest": ancientStrikes,
}
