import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {restoreSummon,summonState} from '../../src/game/systems/Adventure/Heroes/AdventureSummons'
import type {ActorState} from '../../src/game/systems/Adventure/Expedition/AdventureFloorState'

it('rebuilds the same absorbed shadow and resumes the remaining combat time',()=>{
    const {m,raise,scene}=court()
    const u=raise().unit
    m.castAbility()
    scene.combatClock.advance(500)
    const state=structuredClone(m.army.snapshot())
    const summon=summonState(u,new Map([[m,m.id]]),500)
    const next=court().m
    next.army.resume(state)
    restoreSummon({summon,id:'summon:1',name:u.name,x:u.x,y:u.y} as ActorState,new Map([[next.id,next]]))
    expect(next.army.form.remaining).toBe(4500)
    expect(next.army.field.get(state.candidates[0].id)?.absorbed).toBe(true)
    expect(next.attackDamage).toBeCloseTo(m.attackDamage)
})
