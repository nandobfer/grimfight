import {court} from '../support/serginho'
import {expect,it,vi} from 'vitest'
import {AdventureA10Events} from '../../src/game/systems/Adventure/Multiplayer/AdventureA10Events'
import * as fx from '../../src/game/fx/SerginhoFx'

it('presents suction and return once per shadow and silently restores a full frame',()=>{
    const {m,scene,raise}=court()
    const a=raise().unit
    a.id='summon:1'
    raise().unit.id='summon:2'
    const host=new AdventureA10Events(scene,[m])
    const guest=court()
    const make=()=>({
        active:true,visible:true,setPosition:vi.fn().mockReturnThis(),setScale:vi.fn().mockReturnThis(),
        setFrame:vi.fn().mockReturnThis(),setDepth:vi.fn().mockReturnThis(),setAlpha:vi.fn().mockReturnThis(),
        setOrigin:vi.fn().mockReturnThis(),setTint:vi.fn(),destroy:vi.fn(),
    })
    Object.assign(guest.scene,{textures:{exists:(k:string)=>!k.startsWith('fx-'),get:()=>({has:()=>true})},add:{sprite:make,rectangle:make}})
    const peer=new AdventureA10Events(guest.scene,[guest.m])
    const live=host.capture()
    m.castAbility()
    const suspended=host.capture()
    m.army.form.end()
    const returned=host.capture()
    const show=vi.spyOn(fx,'shadowFxAt').mockImplementation(()=>{})
    try{
        peer.apply(live,true)
        expect(peer.minions.has(a.id)).toBe(true)
        peer.apply(suspended)
        peer.apply(suspended)
        expect(peer.minions.has(a.id)).toBe(false)
        expect(show.mock.calls[0]?.[3]).toBe(guest.m)
        peer.apply(returned)
        peer.apply(returned)
        expect(show.mock.calls.map(c=>c[2])).toEqual(['absorb','absorb','transform','return','return'])
        show.mockClear()
        peer.apply(suspended,true)
        peer.apply(suspended)
        peer.apply(returned,true)
        expect(show).not.toHaveBeenCalled()
        peer.apply(suspended,true)
        peer.apply(returned)
        expect(show.mock.calls.map(c=>c[2])).toEqual(['return','return'])
    }finally{show.mockRestore();peer.dispose()}
})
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
