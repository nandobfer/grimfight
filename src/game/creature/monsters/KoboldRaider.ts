import type { Game } from '../../scenes/Game'
import { DungeonMonster } from './DungeonMonster'

export class KoboldRaider extends DungeonMonster {
    static override readonly profile = {
        baseMaxHealth: 185, baseAttackDamage: 17, baseAbilityPower: 17,
        baseSpeed: 76, baseAttackRange: 1, baseAttackSpeed: 0.85,
        abilityName: 'Estocada do Saqueador',
    }
    constructor(game: Game) {
        super(game, 'kobold_raider', { common: 'kobold_raider' })
    }
}
