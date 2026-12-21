import type { Game } from "../../scenes/Game"
import { Monster } from "./Monster"
export class AncientEnt extends Monster {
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
        super(game, "ancient_ent")
        this.manaLocked = true
    }
}
