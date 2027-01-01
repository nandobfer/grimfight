import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {ItemRegistry} from '../../src/game/systems/Items/ItemRegistry'

it('copies the current glove pair without rerolling and renews it on redeployment',()=>{
    const {m,foe,scene}=court()
    const v=foe()
    v.equipItem(ItemRegistry.create('thiefsgloves',scene))
    const pairs=['deathblade','guinsoo','warmog','rabadon']
    let index=0
    const draw=vi.spyOn(ItemRegistry,'randomCompleted').mockImplementation((game,_,dataOnly)=>
        ItemRegistry.create(pairs[index++%pairs.length],game,dataOnly))
    try{
        scene.events.emit('gamestate','fighting')
        expect(v.items.size).toBe(3)
        const original=[...v.items].filter(i=>i.temporarySource==='thiefsgloves')
        expect(original.map(i=>i.key)).toEqual(pairs.slice(0,2))
        v.takeDamage(1e6,m,'normal')
        const first=m.army.live[0]
        expect(draw).toHaveBeenCalledTimes(2)
        const copies=[...first.unit.items].filter(i=>i.temporarySource==='thiefsgloves')
        expect(copies.map(i=>i.key)).toEqual(original.map(i=>i.key))
        expect(copies.every(i=>i.inherited&&!original.includes(i))).toBe(true)
        expect(first.data.equipment).toEqual(['thiefsgloves'])
        expect(first.unit.items.size).toBe(3)
        const ad=first.unit.attackDamage
        expect(first.data.ad).toBeLessThan(ad)
        first.unit.refreshStats()
        expect(first.unit.attackDamage).toBe(ad)
        scene.events.emit('gamestate','idle')
        expect(first.unit.items.size).toBe(1)
        m.army.finish()
        v.destroy()
        scene.state='idle'
        const next=m.army.create(m.army.guard[0],m).unit
        expect(next.items.size).toBe(1)
        expect(next.attackDamage).toBeLessThan(ad)
        scene.state='fighting'
        scene.events.emit('gamestate','fighting')
        expect(next.items.size).toBe(3)
        expect([...next.items].filter(i=>i.temporarySource==='thiefsgloves').map(i=>i.key)).toEqual(pairs.slice(2))
        expect(next.attackDamage).toBeLessThan(ad)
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
