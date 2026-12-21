import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"
export class ForestWolf extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 170,
        baseAttackDamage: 17,
        baseSpeed: 98,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 22,
        abilityName: "Bote",
    }
    constructor(game: Game) {
        super(game, "forest_wolf", { common: "forest_wolf" })
        this.manaLocked = true
    }
}
