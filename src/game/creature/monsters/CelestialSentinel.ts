import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"

export class CelestialSentinel extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 265, baseAttackDamage: 15, baseAbilityPower: 23,
        baseSpeed: 69, baseAttackRange: 1, baseAttackSpeed: 0.85,
        abilityName: "Golpe do Zênite",
    }
    constructor(game: Game) {
        super(game, "celestial_sentinel", { common: "celestial_sentinel" })
    }
}
