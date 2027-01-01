import {court} from '../support/serginho'
import {expect,it} from 'vitest'

it('records the last kill before the team is reset',()=>{
    const {m,enemy}=court()
    enemy.takeDamage(1e7,m,'normal')
    expect(m.army.candidates).toHaveLength(1)
    m.army.finish()
    expect(m.army.guard).toHaveLength(1)
    expect(m.army.field.size).toBe(0)
})
