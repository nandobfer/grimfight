import {court} from '../support/serginho'
import {expect,it} from 'vitest'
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
