import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"

export class SolarConstruct extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 192, baseAttackDamage: 21, baseAbilityPower: 23,
        baseSpeed: 57, baseAttackRange: 3, baseAttackSpeed: 0.72,
        abilityName: "Raio de Aurora",
    }
    constructor(game: Game) {
        super(game, "solar_construct", { common: "solar_construct" })
    }
}
