import {expect,it,vi} from 'vitest'
import {duel} from '../support/kirido'
import {validBlade,playBlade,restoreBlades,type BladeCue} from '../../src/game/fx/KiridoFx'
it.each([true,false])('restores a locally completed draw without replaying its wave (wave ended: %s)',ended=>{
    const {u,scene}=duel()
    const add=vi.spyOn(scene.add,'sprite')
    const cue:BladeCue={kind:'blade',gesture:'awakening',angle:0,percent:0,id:1}
    playBlade(u,cue)
    const [wave,pose]=add.mock.results.map(r=>r.value)
    pose.emit('animationcomplete')
    if(ended)wave.emit('animationcomplete')
    expect(u.alpha).toBe(1)
    const snapshot={through:1,active:[{cue,fx:0,pose:4,fade:0}]}
    restoreBlades(u,snapshot)
    expect(u.alpha).toBe(0)
    restoreBlades(u,snapshot)
    playBlade(u,cue)
    expect(add.mock.calls.map(c=>c[2])).toEqual(['fx-kirido-awakening','kirido','kirido'])
    add.mock.results.at(-1)!.value.emit('animationcomplete')
    expect(u.alpha).toBe(1)
})
it('recovers a missed transition once and rejects late events after a complete snapshot',()=>{
    const {u,scene}=duel()
    const add=vi.spyOn(scene.add,'sprite')
    const cue:BladeCue={kind:'blade',gesture:'awakening',angle:0,percent:0,id:2}
    const phase={cue,fx:0,pose:4,fade:0}
    restoreBlades(u,{through:2,active:[phase]})
    expect(u.alpha).toBe(0)
    expect(add).toHaveBeenCalledOnce()
    restoreBlades(u,{through:2,active:[phase]})
    playBlade(u,cue)
    expect(add).toHaveBeenCalledOnce()
    restoreBlades(u,{through:3,active:[]})
    expect(u.alpha).toBe(1)
    restoreBlades(u,{through:2,active:[phase]})
    playBlade(u,{...cue,id:3})
    expect(add).toHaveBeenCalledOnce()
})
it('displays the exact approved percentage without simulating a guest hit',()=>{
    const {u}=duel(),roll=vi.spyOn(u,'rollDestiny'),hurt=vi.spyOn(u,'takeDamage')
    const cue:BladeCue={kind:'blade',gesture:'dual-parry',angle:.2,percent:70}
    expect(validBlade(cue)).toBe(true);playBlade(u,cue)
    expect(roll).not.toHaveBeenCalled();expect(hurt).not.toHaveBeenCalled()
    for(const percent of [10,75,90,Infinity,NaN])expect(validBlade({...cue,percent})).toBe(false)
    expect(validBlade({...cue,angle:NaN})).toBe(false)
    expect(validBlade({...cue,gesture:'parry'})).toBe(false)
})
