import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"

export class AbyssalCrawler extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 237, baseAttackDamage: 16, baseAbilityPower: 23,
        baseSpeed: 82, baseAttackRange: 1, baseAttackSpeed: 0.85,
        abilityName: "Salto da Fenda",
    }
    constructor(game: Game) {
        super(game, "abyssal_crawler", { common: "abyssal_crawler" })
    }
}
