import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"
export class GlacialGuardian extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1840,
        baseAttackDamage: 34,
        baseSpeed: 63,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 55,
        abilityName: "Sentença Invernal",
    }
    constructor(game: Game) {
        super(game, "glacial_guardian", { boss: "glacial_guardian" })
    }
}
