import { lairCommon } from '../../systems/MonsterAttacks/DragonStrike'
import { BOSS_SPECIES, type BossSpecies } from "../../systems/MonsterAttacks/MonsterAttackPatterns"
import { prepareCommonCast, prepareShadowSpell, TowerBossPattern, TowerMonsterAbility, type TowerCast } from "../../systems/MonsterAttacks/TowerMonsterAbility"
import type { CommonAbilityName } from "../../systems/MonsterAttacks/TowerMonsterBalance"
import { towerBossBalance } from "../../systems/MonsterAttacks/TowerMonsterBalance"
import type { Monster } from "./Monster"

export type DungeonSpecies = { common: CommonAbilityName } | { boss: BossSpecies }

/**
 * Tower ability of a dungeon species. The Adventure drives these monsters through its own
 * controllers (`control`), so with a controller nothing here runs and the original empty cast
 * is kept; in the Tower the ability is planned before the mana is spent and announced on cast.
 */
export class DungeonAbility {
    readonly runner: TowerMonsterAbility
    readonly pattern?: TowerBossPattern
    private planned?: TowerCast

    constructor(
        private readonly owner: Monster,
        private readonly species: DungeonSpecies,
    ) {
        if ("boss" in species) {
            const { pattern, theme } = BOSS_SPECIES[species.boss]
            this.pattern = new TowerBossPattern(owner, pattern)
            this.runner = new TowerMonsterAbility(owner, theme)
        } else this.runner = new TowerMonsterAbility(owner,lairCommon(species.common)?'dragons-lair':undefined)
    }

    canStart(): boolean {
        if (this.owner.control&&!this.owner.royalShadow) return true
        if (this.runner.active) return false
        this.planned = "common" in this.species ? prepareCommonCast(this.owner, this.species.common)
            : this.owner.royalShadow ? prepareShadowSpell(this.owner, BOSS_SPECIES[this.species.boss].pattern)
            : this.pattern?.prepare()
        return !!this.planned
    }

    cast(): boolean | void {
        if (this.owner.control&&!this.owner.royalShadow) return
        const cast = this.pattern && !this.owner.royalShadow ? this.pattern.take() : this.planned
        this.planned = undefined
        if (!cast) return false
        this.runner.start(cast)
        return true
    }

    /** The caster holds still while its warning is up. */
    get holding() {
        return this.runner.active
    }

    tick(delta: number) {
        this.runner.tick(delta)
    }

    reset() {
        this.runner.cancel()
        this.pattern?.reset()
        this.planned = undefined
    }

    destroy() {
        this.runner.destroy()
    }

    static readonly maxBossScale = towerBossBalance.maxBossScale

    /** Boss preparation: the effective mana bar of the dungeon bosses in the Tower. */
    static prepareBossMana(owner: Monster) {
        owner.baseMaxMana = towerBossBalance.maxMana
    }
}
