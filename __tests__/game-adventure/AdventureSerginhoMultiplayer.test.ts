import {court} from '../support/serginho'
import {expect,it} from 'vitest'
import {characterDetails} from '../../src/game/systems/Adventure/AdventureCharacterPresentation'

it('sends serializable guard state and forbids replica rerolls',()=>{
    const {m,raise,foe,scene,roll}=court()
    const a=raise()
    m.castAbility()
    const view=structuredClone(characterDetails(m))
    expect(view.guard?.units[0]).toMatchObject({id:a.data.id,state:'Absorvida'})
    Object.defineProperty(scene,'isAdventureReplica',{value:true})
    const v=foe()
    v.health=0
    m.army.extract(v)
    expect(roll).toHaveBeenCalledOnce()
})
