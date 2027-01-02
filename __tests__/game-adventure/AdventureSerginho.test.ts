import {court} from '../support/serginho'
import {ExpeditionRuntime} from '../../src/game/systems/Adventure/Expedition/ExpeditionRuntime'

it('resolves the NPC guard on the boss kill during assimilation',()=>{
    const {scene,m,u,raise,foe}=court()
    raise()
    m.castAbility()
    const king=foe('lich')
    king.id='king'
    king.takeDamage(1e6,m,'normal')
    expect(m.army.form.bonus).toBeDefined()
    expect(m.army.candidates.some(c=>c.boss)).toBe(true)
    const noop=()=>{}
    const flow={phase:'battle',resolve:()=>{flow.phase='won';return 'won'}}
    const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        game:scene,flow,channels:new Map(),economy:{authority:{prize:noop},changed:noop},
        party:{people:[{unit:u}],humans:[{unit:u}],npc:new Map([[1,{unit:m}]]),flushExperience:noop,experience:{progress:{level:1}}},
        group:{rotation:{carrier:king},alive:()=>false,finish:noop},gate:{activate:noop},boss:{},
        silence:noop,room:noop,sync:noop,deliver:noop,markers:{clear:noop},effects:{clear:noop},commonEffects:new Map(),
    })
    runtime.tick(1)
    expect(m.army.form.bonus).toBeUndefined()
    expect(m.army.candidates).toHaveLength(0)
    expect(m.army.guard[0].species).toBe('lich')
    expect(m.army.field.size).toBe(0)
})
import {expect,it} from 'vitest'
import {melee} from '../../src/game/systems/Adventure/Heroes/AdventureA08'
import {AdventureCombatState} from '../../src/game/systems/Adventure/AdventureCombatState'
import {AdventureController} from '../../src/game/systems/Adventure/AdventureController'
import {AdventureCompanion} from '../../src/game/systems/Adventure/Party/AdventureCompanion'
import {AdventureEncounter} from '../../src/game/systems/Adventure/AdventureEncounter'
import type {DungeonNavigation} from '../../src/game/systems/Adventure/Dungeon/DungeonNavigation'

it.each([false,true])('waits for combat then spends full mana (companion: %s)',npc=>{
    const {m,enemy,raise,playAnimation,scene}=court()
    if(npc){
        raise()
        m.army.finish()
        m.army.explore(false)
        expect(m.army.live).toHaveLength(1)
    }
    const encounter=new AdventureEncounter('run','p')
    m.control=npc?new AdventureCompanion(m,encounter,{geo:[]} as unknown as DungeonNavigation,0):
        new AdventureController(m,encounter,[])
    m.adventureCombat=new AdventureCombatState(m,()=>{})
    m.gainMana(m.maxMana)
    expect(m.mana).toBe(m.maxMana)
    m.adventureCombat.contact(enemy)
    const guard=m.army.live[0]?.unit
    guard?.teleportTo(70,130)
    m.selfUpdate(0)
    expect(m.mana).toBe(0)
    expect(m.army.form.bonus).toBeDefined()
    expect(m.army.view().absorbed).toBe(Number(npc))
    playAnimation(m)
    m.teleportTo(300,180)
    m.gainMana(m.maxMana)
    m.selfUpdate(scene.combatClock.advance(m.army.form.remaining))
    expect(m.mana).toBe(0)
    expect(m.army.form.bonus).toBeUndefined()
    if(npc)expect([guard.x,guard.y]).toEqual([70,130])
})

it('uses melee and keeps the confrontation until the shadow disengages',()=>{
    const {m,raise,enemy,scene}=court()
    expect(melee).toContain(m.name)
    expect(m.attackRange).toBe(1)
    const u=raise().unit
    u.adventureCombat=new AdventureCombatState(u,()=>{})
    u.adventureCombat.contact(enemy)
    m.army.explore(false)
    expect(m.army.candidates).toHaveLength(1)
    scene.combatClock.advance(6000)
    u.adventureCombat.advance()
    m.army.explore(false)
    expect(m.army.guard).toHaveLength(1)
})
