import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"

export class Devourer extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1690, baseAttackDamage: 34, baseAbilityPower: 52,
        baseSpeed: 57, baseAttackRange: 1, baseAttackSpeed: 0.85,
        abilityName: "Colapso Gravitacional",
    }
    constructor(game: Game) {
        super(game, "devourer", { boss: "devourer" })
    }
}
