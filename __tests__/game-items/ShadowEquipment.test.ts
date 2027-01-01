import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'

it('applies repeated items exactly once before inheritance and locks both copies',()=>{
    const {m,foe,scene,roll}=court()
    const v=foe()
    for(let i=0;i<2;i++)v.equipItem(ItemRegistry.create('deathblade',scene))
    expect(v.items.size).toBe(2)
    v.refreshStats()
    const ad=v.attackDamage
    roll.mockReturnValue(18)
    v.takeDamage(1e6,m,'normal')
    const u=m.army.live[0].unit
    u.refreshStats()
    expect(u.attackDamage).toBeCloseTo(ad/2)
    expect(u.items.size).toBe(2)
    for(const item of u.items)expect(u.requestUnequip(item)).toBe(false)
    expect(u.equipItem(ItemRegistry.create('rod',scene))).toBeUndefined()
})
