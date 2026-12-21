import type { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
export class ForestWolf extends Monster {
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
        super(game, "forest_wolf")
        this.manaLocked = true
    }
}
