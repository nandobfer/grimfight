import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {DeathEaterTrait} from '../../src/game/systems/Traits/DeathEaterTrait'
it('ends a solo transformation on death without creating a shadow on revival',()=>{
    const {m,enemy,frame}=court()
    const trait=new DeathEaterTrait(['serginho'])
    trait.activeStage=2
    trait.applyModifier(m)
    m.gainMana(m.maxMana)
    expect(m.army.form.bonus).toBeDefined()
    m.takeDamage(1e6,enemy,'normal')
    expect(m.army.form.bonus).toBeUndefined()
    expect(m.army.waiting).toBe(true)
    frame(1001)
    expect(m.active).toBe(true)
    expect(m.army.field.size).toBe(0)
})

it('returns the fallen once, leaves survivors intact and dissolves on final death',()=>{
    const {m,raise,enemy,frame}=court()
    const trait=new DeathEaterTrait(['serginho'])
    trait.activeStage=2
    trait.applyModifier(m)
    const a=raise().unit,b=raise().unit
    a.takeDamage(1e6,enemy,'normal')
    b.health=11
    m.takeDamage(1e6,enemy,'normal')
    expect(m.army.waiting).toBe(true)
    expect(b.active).toBe(true)
    frame(1001)
    expect(m.active).toBe(true)
    expect(a.health).toBeCloseTo(a.maxHealth/2)
    m.speed=a.speed+25
    expect(a.movementSpeed).toBe(m.speed)
    expect(b.health).toBe(11)
    m.takeDamage(1e6,enemy,'normal')
    expect(m.army.field.size).toBe(0)
})
