import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'

it('opens inherited gloves on extraction and each redeployment without persisting temporary pieces',()=>{
    const {m,foe,scene}=court()
    const v=foe()
    v.equipItem(ItemRegistry.create('thiefsgloves',scene))
    const draw=vi.spyOn(ItemRegistry,'randomCompleted').mockImplementation((game,exclude,dataOnly)=>
        ItemRegistry.create(exclude?.includes('deathblade')?'guinsoo':'deathblade',game,dataOnly))
    try{
        scene.events.emit('gamestate','fighting')
        expect(v.items.size).toBe(3)
        v.takeDamage(1e6,m,'normal')
        const first=m.army.live[0]
        expect(first.data.equipment).toEqual(['thiefsgloves'])
        expect(first.unit.items.size).toBe(3)
        const ad=first.unit.attackDamage
        expect(first.data.ad).toBeLessThan(ad)
        first.unit.refreshStats()
        expect(first.unit.attackDamage).toBe(ad)
        scene.events.emit('gamestate','idle')
        expect(first.unit.items.size).toBe(1)
        m.army.finish()
        scene.state='idle'
        const next=m.army.create(m.army.guard[0],m).unit
        expect(next.items.size).toBe(1)
        expect(next.attackDamage).toBeLessThan(ad)
        scene.state='fighting'
        scene.events.emit('gamestate','fighting')
        expect(next.items.size).toBe(3)
        expect(next.attackDamage).toBe(ad)
        for(const item of next.items)expect(next.requestUnequip(item)).toBe(false)
    }finally{draw.mockRestore()}
})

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
