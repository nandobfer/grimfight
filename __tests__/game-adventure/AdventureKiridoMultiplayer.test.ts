import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {validBlade,playBlade,type BladeCue} from '../../src/game/fx/KiridoFx'
it('displays the exact approved percentage without simulating a guest hit',()=>{
    const {u}=duel(),roll=vi.spyOn(u,'rollDestiny'),hurt=vi.spyOn(u,'takeDamage')
    const cue:BladeCue={kind:'blade',gesture:'dual-parry',angle:.2,percent:70}
    expect(validBlade(cue)).toBe(true);playBlade(u,cue)
    expect(roll).not.toHaveBeenCalled();expect(hurt).not.toHaveBeenCalled()
    for(const percent of [10,75,90,Infinity,NaN])expect(validBlade({...cue,percent})).toBe(false)
    expect(validBlade({...cue,angle:NaN})).toBe(false)
    expect(validBlade({...cue,gesture:'parry'})).toBe(false)
})
