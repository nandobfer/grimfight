import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"
export class Archdemon extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 2040,
        baseAttackDamage: 36,
        baseSpeed: 58,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 55,
        abilityName: "Ira Vulcânica",
    }
    constructor(game: Game) {
        super(game, "archdemon", { boss: "archdemon" })
    }
}
