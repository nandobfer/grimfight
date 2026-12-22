import type { Game } from "../../scenes/Game"
import { DungeonMonster } from "./DungeonMonster"

export class VoidWatcher extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 201, baseAttackDamage: 20, baseAbilityPower: 23,
        baseSpeed: 55, baseAttackRange: 3, baseAttackSpeed: 0.72,
        abilityName: "Olhar da Ruína",
    }
    constructor(game: Game) {
        super(game, "void_watcher", { common: "void_watcher" })
    }
}
