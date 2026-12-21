import type { Game } from "../../scenes/Game"
import { DungeonBoss } from "./DungeonMonster"
import { Summon } from '../../systems/Summon'
import { guardsRaised } from '../../systems/MonsterAttacks/EnemyGuards'
export class Lich extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1710,
        baseAttackDamage: 36,
        baseSpeed: 58,
        baseAttackRange: 1,
        baseAttackSpeed: 0.85,
        baseAbilityPower: 55,
        abilityName: "Julgamento das Almas",
    }
    constructor(game: Game) {
        super(game, "lich", { boss: "lich" })
    }

    override onBossStrike() {
        Summon.guard(this)
    }

    override reset() {
        guardsRaised.delete(this)
        super.reset()
    }
}
