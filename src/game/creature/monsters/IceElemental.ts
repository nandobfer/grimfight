import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"
export class IceElemental extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 255,
        baseAttackDamage: 16,
        baseSpeed: 62,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 22,
        abilityName: "Ruptura",
    }
    constructor(game: Game) {
        super(game, "ice_elemental", { common: "ice_elemental" })
        this.manaLocked = true
    }
}
