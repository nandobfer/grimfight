import { lairCommon } from '../../systems/MonsterAttacks/DragonStrike'
import { BOSS_SPECIES, type BossSpecies } from "../../systems/MonsterAttacks/MonsterAttackPatterns"
import { commonCast, prepareCommonCast, prepareShadowSpell, shadowSpell, TowerBossPattern, TowerMonsterAbility, type TowerCast } from "../../systems/MonsterAttacks/TowerMonsterAbility"
import type { CommonAbilityName } from "../../systems/MonsterAttacks/TowerMonsterBalance"
import { towerBossBalance } from "../../systems/MonsterAttacks/TowerMonsterBalance"
import type { Monster } from "./Monster"

export type DungeonSpecies = { common: CommonAbilityName } | { boss: BossSpecies }
export type ShadowCast = NonNullable<ReturnType<TowerMonsterAbility['shadowCheckpoint']>>

/**
 * Tower ability of a dungeon species. The Adventure drives these monsters through its own
 * controllers except for allied shadows, which use the same native spell in both modes.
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

    resumeShadow(saved: ShadowCast) {
        const shadow = this.owner.royalShadow
        if (!shadow || this.owner.frozen || this.owner.health <= 0) return
        if (shadow.absorbed) {
            shadow.pendingCast = { ability: this, saved }
            return
        }
        if (!this.owner.active) return
        const {strike,raw} = saved
        if ('common' in this.species) {
            this.runner.start(commonCast(this.owner, this.species.common, strike, raw), strike.remaining, true)
        } else {
            const attack = this.pattern?.pattern[strike.kind]
            if (attack && attack.name === this.owner.abilityName)
                this.runner.start(shadowSpell(this.owner, attack, strike), strike.remaining, true)
        }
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
