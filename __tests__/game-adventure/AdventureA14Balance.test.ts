import {it,expect} from 'vitest'
import {chestBonus} from '../../src/game/systems/Adventure/Economy/AdventureEconomyBalance'
import {AdventureEconomy} from '../../src/game/systems/Adventure/Economy/AdventureEconomy'
import {AdventureLoot} from '../../src/game/systems/Adventure/Economy/AdventureLoot'
import {generate} from '../../src/game/systems/Adventure/Dungeon/DungeonGenerator'
import {economyLayout} from '../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout'

it.each([1,2,3,4])('o bônus do baú pequeno é materializado uma única vez para %i humanos',humans=>{
    const c={size:'small',theme:'dragons-lair',seed:42,floor:1} as const
    const loot=new AdventureLoot(c,{components:()=>['bow'],completed:()=>['armor'],combinationResultFor:()=>null})
    const layout=economyLayout(generate(c),c)
    const chests=new Map(layout.chests.map(c=>[c.id,c.source]))
    const ids=Array.from({length:humans},(_,i)=>'p'+i)
    const market=new AdventureEconomy(loot,chests,ids)
    const {id,source}=layout.chests[0]
    const point={x:100,y:100}
    const access={position:point,place:()=>point,near:()=>true}
    expect(market.reward(source,id,access)).toBe(true)
    expect(market.reward(source,id,access)).toBe(false)
    const drops=market.market.ground.filter(d=>d.kind==='gold')
    expect(drops).toHaveLength(1)
    const restored=new AdventureEconomy(loot,chests,ids,market.carry(),market.snapshot())
    expect(restored.reward(source,id,access)).toBe(false)
    expect(restored.market.ground).toEqual(market.market.ground)
    expect(drops[0].amount).toBe(loot.roll(source,id).gold+chestBonus(c.size,humans))
    expect(chestBonus(c.size,humans)>0).toBe(humans>=3)
    expect(chestBonus('medium',humans)).toBe(0)
    expect(chestBonus('large',humans)).toBe(0)
})
