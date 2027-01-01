import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {pendingCombat,resumeCombat} from '../../src/game/systems/Adventure/Expedition/AdventurePendingCombat'
import {installAnimationClock} from '../support/phaserAnimationClock'
function controlled(){
    const a=duel(),{u}=a
    Object.assign(u,{control:{beginAttack:()=>()=>u.landAttack(),validFollowUp:()=>true,canCast:()=>true}})
    const clock=installAnimationClock(u,['up','down','left','right'].map(dir=>({key:`kirido-attacking1-${dir}`,frames:8})))
    return {...a,clock}
}
it.each([[200,2],[520,1],[770,0]])('reload after %i ms executes only %i remaining hits',(time,count)=>{
    const a=controlled();a.u.restoreDual(4000);a.u.startAttack();a.clock.step(time);a.scene.combatClock.advance(time)
    const s=pendingCombat(a.u,new Map([[a.enemy,'enemy']]),time)
    expect(s.attack).toBeDefined();expect(s.dual?.remaining).toBe(4000-time)
    const b=controlled();const hit=vi.spyOn(b.enemy,'takeDamage')
    resumeCombat(b.u,JSON.parse(JSON.stringify({...s,pending:count===2?'enemy':undefined})),new Map([['enemy',b.enemy]]))
    expect(b.u.remaining).toBe(s.dual!.remaining);b.clock.step(900);expect(hit).toHaveBeenCalledTimes(count)
})
