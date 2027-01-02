import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {validGuard} from '../../src/game/creature/classes/serginho/ShadowState'

it('round trips a real capture and rejects duplicated or forged identities',()=>{
    const {m,raise}=court()
    raise()
    m.army.finish()
    const guard=structuredClone(m.getDto().guard!)
    const valid=(g:unknown)=>validGuard(g,n=>n==='skeleton',()=>false)
    expect(valid(guard)).toBe(true)
    expect(valid([...guard,...guard])).toBe(false)
    expect(valid([{...guard[0],species:'fake'}])).toBe(false)
})
