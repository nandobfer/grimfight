import type { Game } from '../../scenes/Game'
import { DungeonMonster } from './DungeonMonster'

export class KoboldBomber extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 167, baseAttackDamage: 19, baseAbilityPower: 19,
        baseSpeed: 54, baseAttackRange: 3, baseAttackSpeed: 0.68,
        abilityName: 'Carga Explosiva',
    }
    constructor(game: Game) {
        super(game, 'kobold_bomber', { common: 'kobold_bomber' })
    }
}
