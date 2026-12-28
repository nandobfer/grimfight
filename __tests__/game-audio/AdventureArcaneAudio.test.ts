import {it,expect,vi} from "vitest"
import {iceArena} from "./iceArena"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import {AdventureProtocol} from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import {version} from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"

it("recusa o protocolo anterior, sem fases arcanas",()=>{
    const protocol=new AdventureProtocol()
    const packet={kind:"combat",attempt:"a",room:"r",v:version}
    expect(protocol.decode(JSON.stringify(packet),false)).toEqual(packet)
    expect(protocol.decode(JSON.stringify({...packet,v:version.replace(/actions-\d+/,"actions-5")}),false)).toBeUndefined()
})

it("aceita o resultado visível uma vez e recusa ator, tempo e vítima inválidos",()=>{
    const a=iceArena(),actors=[a.hero("sorita"),a.enemy]
    const guest={host:false,hostAge:(sent:number)=>1000-sent} as AdventureSession
    const events=new AdventureCombatEvents(a.scene,guest,actors,new Map(),vi.fn())
    try {
        events.revealAudio(2,new Set(actors))
        const e={action:"action",index:0,event:"die6",occurrence:5,point:{x:50,y:20},victim:1,world:2,sentAt:990,seq:1}
        events.receive(e)
        events.receive(e)
        events.receive({...e,seq:2,event:"flowStart"})
        events.receive({...e,seq:3,victim:undefined})
        events.receive({...e,seq:4,sentAt:0})
        events.receive({...e,seq:5,occurrence:undefined})
        events.receive({...e,seq:6,occurrence:6,stopCue:true})
        events.receive({...e,seq:7,occurrence:6})
        expect(a.play).toHaveBeenCalledOnce()
        expect(a.play.mock.calls[0][4]).toMatchObject({victim:a.enemy,occurrence:5})
    }finally{events.dispose()}
})
it("o feixe exige ambos os atores observados e a confirmação A10 no mesmo quadro",()=>{
    const a=iceArena(),actors=[a.hero("dranho"),a.enemy]
    Object.defineProperty(a.scene,"isAdventureReplica",{value:true})
    const frame=[{key:"flowBeam" as const,actor:0,target:1,id:3,x:10,y:10,progress:0}]
    const seen=new Set(actors),beams=[{owner:0,target:1}]
    a.ice.apply(frame,actors,seen)
    a.ice.apply(frame,actors,new Set([actors[0]]),beams)
    expect(a.startPersistent).not.toHaveBeenCalled()
    a.ice.apply(frame,actors,seen,beams)
    a.ice.apply(frame,actors,seen,beams)
    expect(a.startPersistent).toHaveBeenCalledOnce()
    a.ice.apply([],actors,seen)
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    expect(a.cues()).toEqual([])
})
