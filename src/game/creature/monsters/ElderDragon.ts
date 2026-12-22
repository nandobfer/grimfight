import type { Game } from '../../scenes/Game'
import { DungeonBoss } from './DungeonMonster'

export class ElderDragon extends DungeonBoss {
    static override readonly profile = {
        baseMaxHealth: 1710, baseAttackDamage: 33, baseAbilityPower: 52,
        baseSpeed: 58, baseAttackRange: 1, baseAttackSpeed: 0.82,
        abilityName: 'Sopro do Ancião',
    }
    constructor(game: Game) {
        super(game, 'elder_dragon', { boss: 'elder_dragon' })
    }
}
