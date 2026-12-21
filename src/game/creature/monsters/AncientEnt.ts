import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"
export class AncientEnt extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1960,
        baseAttackDamage: 36,
        baseSpeed: 58,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 55,
        abilityName: "Ira da Floresta",
    }
    constructor(game: Game) {
        super(game, "ancient_ent", { boss: "ancient_ent" })
    }
}
