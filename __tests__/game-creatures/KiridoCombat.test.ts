import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {instinct,auroraDamage} from '../../src/game/creature/classes/KiridoCombat'
import {DestinyTrait} from '../../src/game/systems/Traits/DestinyTrait'
it.each([1,2,3,4,5,6,7,8])('keeps the highest complete pair at Destiny %i',n=>{
    const {u,enemy}=duel(),trait=new DestinyTrait(['kirido'])
    trait.activeStage=n;trait.applyModifier(u)
    u.gainMana(u.maxMana)
    const pairs=[[4,1],[2,4],[3,4],[4,4],[1,2],[3,2],[4,1],[1,4]].slice(0,n)
    const values=[...Array(n).fill(9),...pairs.flat()]
    const dice=vi.spyOn(Phaser.Math,'Between').mockImplementation(()=>values.shift()!)
    try{
        expect(u.defendBasicHit(enemy)).toEqual({kind:'parry',percent:Math.max(...pairs.map(([a,b])=>a+b))*10})
        expect(dice).toHaveBeenCalledTimes(n*3)
        trait.cleanup(u);expect(u.destinyRolls).toBe(1)
    }finally{dice.mockRestore()}
})
it('dodge short circuits and 9 parries at both extremes',()=>{
    const roll=vi.fn(()=>10)
    expect(instinct(true,roll)).toEqual({kind:'dodge'});expect(roll).toHaveBeenCalledOnce()
    for(const dual of [true,false])for(const face of [1,4])expect(instinct(dual,(d,n)=>d===10?9:n*face)).toEqual({kind:'parry',percent:(dual?2:1)*face*10})
    expect(auroraDamage(40,50)).toBe(55)
})
