import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"
export class InfernalBrute extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 285,
        baseAttackDamage: 16,
        baseSpeed: 62,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 22,
        abilityName: "Marreta Vulcânica",
    }
    constructor(game: Game) {
        super(game, "infernal_brute", { common: "infernal_brute" })
    }
}
