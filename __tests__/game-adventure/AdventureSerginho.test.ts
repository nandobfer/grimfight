import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {melee} from '../../src/game/systems/Adventure/Heroes/AdventureA08'
import {AdventureCombatState} from '../../src/game/systems/Adventure/AdventureCombatState'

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
