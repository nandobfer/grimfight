import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"

export class Seraph extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1580, baseAttackDamage: 35, baseAbilityPower: 52,
        baseSpeed: 61, baseAttackRange: 1, baseAttackSpeed: 0.85,
        abilityName: "Juízo da Luz",
    }
    constructor(game: Game) {
        super(game, "seraph", { boss: "seraph" })
    }
}
