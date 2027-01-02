import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {restoreSummon,summonState} from '../../src/game/systems/Adventure/Heroes/AdventureSummons'
import type {ActorState} from '../../src/game/systems/Adventure/Expedition/AdventureFloorState'
import {duration} from '../../src/game/creature/classes/serginho/ShadowRules'

it('restores a pre-update aggregate verbatim even with no physical actors',()=>{
    const {m}=court()
    const state=m.army.snapshot()
    const bonus={ad:4,ap:9,shield:3,speed:.2}
    const ad=m.attackDamage,ap=m.abilityPower
    m.army.resume({...state,bonus,remaining:duration/3})
    expect(m.attackDamage).toBeCloseTo(ad+bonus.ad)
    expect(m.abilityPower).toBeCloseTo(ap+bonus.ap)
    expect(m.army.form.remaining).toBe(duration/3)
    expect(m.army.field.size).toBe(0)
})

it('rebuilds the same absorbed shadow and resumes the remaining combat time',()=>{
    const {m,raise,scene}=court()
    const u=raise().unit
    u.teleportTo(190,140)
    u.health=7
    m.gainMana(m.maxMana)
    scene.combatClock.advance(500)
    const state=structuredClone(m.army.snapshot())
    const summon=summonState(u,new Map([[m,m.id]]),500)
    const next=court().m
    next.army.resume(state)
    restoreSummon({summon,id:'summon:1',name:u.name,x:u.x,y:u.y,health:u.health} as ActorState,new Map([[next.id,next]]))
    expect(next.army.form.remaining).toBe(duration-500)
    next.speed=u.speed+100
    expect(next.army.field.get(state.candidates[0].id)?.unit.movementSpeed).toBe(next.speed)
    expect(next.army.field.get(state.candidates[0].id)?.absorbed).toBe(true)
    expect(next.attackDamage).toBeCloseTo(m.attackDamage)
    next.teleportTo(310,120)
    next.army.form.end()
    const restored=next.army.live[0].unit
    expect([restored.x,restored.y,restored.health]).toEqual([190,140,7])
    expect(restored.movementSpeed).toBe(next.speed)
})
