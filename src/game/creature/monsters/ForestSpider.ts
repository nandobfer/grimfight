import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"
export class ForestSpider extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 185,
        baseAttackDamage: 14,
        baseSpeed: 70,
        baseAttackRange: 3,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 22,
        abilityName: "Teia",
    }
    constructor(game: Game) {
        super(game, "forest_spider", { common: "forest_spider" })
        this.manaLocked = true
    }
}
