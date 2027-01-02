import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {AdventureCompanion} from '../../src/game/systems/Adventure/Party/AdventureCompanion'
import {AdventureEncounter} from '../../src/game/systems/Adventure/AdventureEncounter'
import {training} from '../../src/game/systems/Adventure/AdventureTypes'
import type {DungeonNavigation} from '../../src/game/systems/Adventure/Dungeon/DungeonNavigation'

it('keeps the shadow pace while the owner waits for revival, with a single web penalty',()=>{
    const {m,raise,scene}=court()
    const u=raise().unit
    m.speed=u.speed+80
    m.active=false
    m.army.waiting=true
    Object.assign(scene,{combatProximity:{queryCircle:()=>[],queryAvoidanceNeighbors:()=>[],invalidate(){}}})
    const nav={geo:[],clear:()=>true} as unknown as DungeonNavigation
    const ai=new AdventureCompanion(u,new AdventureEncounter('run','p'),nav,0)
    ai.leader=m
    u.control=ai
    ai.decide()
    const pace=()=>Math.hypot(u.body.velocity.x,u.body.velocity.y)
    expect(pace()).toBeCloseTo(m.speed*training.speedFactor)
    const origin={x:u.x,y:u.y}
    ai.warn({kind:0,origin,points:[origin],angle:0,length:0,radius:23,duration:1000,remaining:1000})
    m.speed+=20
    ai.decide()
    expect(ai.state).toBe('Esquivando')
    expect(pace()).toBeCloseTo(m.speed*training.speedFactor)
    u.webbed=true
    ai.decide()
    expect(pace()).toBeCloseTo(training.speedFactor*u.movementSpeed)
    u.rooted=true
    ai.decide()
    expect(pace()).toBe(0)
    ai.warn()
    m.active=true
    m.army.waiting=false
    u.rooted=u.webbed=false
    m.teleportTo(u.x+400,u.y)
    ai.decide()
    expect(pace()).toBeGreaterThan(m.speed*training.speedFactor)
})
