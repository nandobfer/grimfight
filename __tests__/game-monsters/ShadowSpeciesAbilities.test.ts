import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {TowerBossPattern,TowerMonsterAbility} from '../../src/game/systems/MonsterAttacks/TowerMonsterAbility'

it.each(['lich','glacial_guardian'])('%s casts its named spell without a boss rotation in either mode',species=>{
    const prepare=vi.spyOn(TowerBossPattern.prototype,'prepare')
    const take=vi.spyOn(TowerBossPattern.prototype,'take')
    const start=vi.spyOn(TowerMonsterAbility.prototype,'start')
    try{
        for(const adventure of [false,true]){
            const {m,foe,enemy}=court()
            const boss=foe(species)
            boss.boss=true
            boss.takeDamage(1e6,m,'normal')
            const u=m.army.live[0].unit
            if(adventure)Object.assign(u,{control:{canCast:()=>true}})
            u.target=enemy
            u.gainMana(u.maxMana)
            expect(u.mana).toBe(0)
            expect(start.mock.calls.at(-1)?.[0].strike.name).toBe(u.abilityName)
            start.mockClear()
        }
        expect(prepare).not.toHaveBeenCalled()
        expect(take).not.toHaveBeenCalled()
    }finally{prepare.mockRestore();take.mockRestore();start.mockRestore()}
})
it('binds the necromancer summon to the allied side until its caster dies',()=>{
    const {m,raise,enemy}=court()
    const caster=raise('skeleton_necromancer').unit
    caster.target=enemy
    caster.gainMana(caster.maxMana)
    const helper=m.team.minions.getChildren().find(u=>u.shadowSummoner===caster)
    expect(helper?.master).toBe(m)
    expect(helper?.getEnemyTeam()).toBe(enemy.team)
    caster.takeDamage(1e6,enemy,'normal')
    expect(helper?.active).toBe(false)
})

it('keeps native ranged abilities and targets the hostile group',()=>{
    const {m,raise,enemy}=court()
    const mage=raise('skeleton_cryomancer').unit
    expect(mage.getEnemyTeam()).toBe(enemy.team)
    expect(mage.attackRange).toBeGreaterThan(m.attackRange)
    mage.target=enemy
    mage.gainMana(mage.maxMana)
    expect(mage.mana).toBe(0)
    expect(mage.casting).toBe(true)
})
