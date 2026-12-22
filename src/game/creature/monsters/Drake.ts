import type { Game } from '../../scenes/Game'
import { DungeonMonster } from './DungeonMonster'

export class Drake extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 236, baseAttackDamage: 21, baseAbilityPower: 21,
        baseSpeed: 61, baseAttackRange: 3, baseAttackSpeed: 0.72,
        abilityName: 'Sopro de Brasas',
    }
    constructor(game: Game) {
        super(game, 'drake', { common: 'drake' })
    }
}
