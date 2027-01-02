import {it,expect} from 'vitest'
import {court} from '../support/serginho'
it('only attempts the final half of a boss and strips promotion',()=>{
    const {m,foe,roll}=court()
    const king=foe('slime'),half=foe('slime')
    const hp=half.baseMaxHealth
    king.boss=true
    half.bossRoot=king
    half.isClone=true
    half.baseMaxHealth*=10
    king.takeDamage(1e6,m,'normal')
    expect(roll).not.toHaveBeenCalled()
    half.takeDamage(1e6,m,'normal')
    expect(roll).toHaveBeenCalledOnce()
    expect(m.army.live[0].data.boss).toBe(true)
    expect(m.army.live[0].unit.baseMaxHealth).toBe(hp)
})
it('credits successive lethal hits directly to the original monarch',()=>{
    const {m,raise,foe,roll}=court()
    const first=raise()
    const v=foe()
    v.takeDamage(1e6,first.unit,'normal',false,true,'basic')
    m.army.extract(v)
    expect(roll).toHaveBeenCalledTimes(2)
    expect(m.army.live.map(s=>s.unit.master===m)).toEqual([true,true])
})
it('resolves failures once, skips summons and rejects ordinary rolls against bosses',()=>{
    const {m,foe,roll}=court()
    const v=foe()
    v.boss=true
    roll.mockReturnValue(19)
    v.takeDamage(1e6,m,'normal',false,true,'attack')
    m.army.extract(v)
    const guard=foe()
    guard.master=v
    guard.takeDamage(1e6,m,'normal',false,true,'attack')
    expect(roll).toHaveBeenCalledOnce()
    expect(m.army.live).toHaveLength(0)
})
