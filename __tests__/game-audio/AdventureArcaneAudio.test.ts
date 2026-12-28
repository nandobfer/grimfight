import {it,expect,vi} from "vitest"
import {iceArena} from "./iceArena"
import * as dice from "../../src/game/fx/SoritaDiceFx"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import {AdventureProtocol} from "../../src/game/systems/Adventure/Multiplayer/AdventureProtocol"
import {version} from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"

it("recusa o protocolo anterior, sem fases arcanas",()=>{
    const protocol=new AdventureProtocol()
    const packet={kind:"combat",attempt:"a",room:"r",v:version}
    expect(protocol.decode(JSON.stringify(packet),false)).toEqual(packet)
    expect(protocol.decode(JSON.stringify({...packet,v:version.replace(/actions-\d+/,"actions-7")}),false)).toBeUndefined()
})

it("aceita o resultado visível uma vez e recusa ator, tempo e vítima inválidos",()=>{
    const a=iceArena(),actors=[a.hero("sorita"),a.enemy]
    const guest={host:false,hostAge:(sent:number)=>1000-sent} as AdventureSession
    const events=new AdventureCombatEvents(a.scene,guest,actors,new Map(),vi.fn())
    try {
        events.revealAudio(2,new Set(actors))
        const show=vi.fn()
        a.scene.events.on("adventure-result",show)
        const e={action:"action",index:0,event:"die6",occurrence:5,point:{x:50,y:20},victim:1,world:2,sentAt:990,seq:1}
        events.receive(e)
        const outcome={kind:"dice",roll:6,...e.point}
        events.receive({...e,seq:2,action:"result",outcome})
        events.receive({...e,seq:3,outcome,event:"die5"})
        events.receive({...e,seq:4,outcome,victim:undefined})
        events.receive({...e,seq:5,outcome,sentAt:-1})
        events.receive({...e,seq:6,outcome,occurrence:undefined})
        expect(a.play).not.toHaveBeenCalled()
        expect(show).not.toHaveBeenCalled()
        events.receive({...e,seq:7,outcome})
        events.receive({...e,seq:8,outcome})
        events.resetAudio(2)
        events.revealAudio(3,new Set(actors))
        events.receive({...e,seq:9,outcome})
        expect(show).toHaveBeenCalledOnce()
        expect(show.mock.invocationCallOrder[0]).toBeLessThan(a.play.mock.invocationCallOrder[0])
        expect(a.play).toHaveBeenCalledOnce()
        expect(a.play.mock.calls[0][4]).toMatchObject({victim:a.enemy,occurrence:5})
    }finally{events.dispose()}
})
it("D6 visível entregue com 230 ms mostra o seis uma vez, sem voz ou repetição",()=>{
    const a=iceArena(),actors=[a.hero("sorita"),a.enemy]
    const guest={host:false,hostAge:(sent:number)=>1000-sent} as AdventureSession
    const events=new AdventureCombatEvents(a.scene,guest,actors,new Map(),vi.fn())
    const show=vi.fn(), visual=vi.spyOn(dice,"SoritaDiceFx")
    a.scene.events.on("adventure-result",show)
    const point={x:50,y:20},outcome={kind:"dice",roll:6,...point}
    const packet={action:"action",index:0,event:"die6",occurrence:8,point,victim:1,world:2,sentAt:770,outcome}
    try{
        events.revealAudio(2,new Set(actors))
        events.receive({...packet,seq:1})
        expect(show).toHaveBeenCalledWith(actors[0],outcome)
        events.receive({...packet,seq:2,sentAt:990})
        events.resetAudio(2)
        events.revealAudio(3,new Set(actors))
        events.receive({...packet,seq:3})
        expect(visual).toHaveBeenCalledExactlyOnceWith(actors[0],6,point.x,point.y)
        expect(show).toHaveBeenCalledOnce()
        expect(a.play).not.toHaveBeenCalled()
    }finally{events.dispose();visual.mockRestore();a.scene.events.off("adventure-result",show)}
})
it.each([[110,110],[40,180],[180,40]])("calibração %i/%i ms preserva o colapso atual e rejeita o histórico",(up,down)=>{
    const a=iceArena(),actors=[a.hero("robilton")]
    const guest=new AdventureSession(vi.fn())
    guest.id="guest"
    guest.lobby.attempt="round"
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    const events=new AdventureCombatEvents(a.scene,guest,actors,new Map(),vi.fn())
    try{
        guest.spawned("map")
        now.mockReturnValue(100+up+down)
        guest["receive"]("host",{kind:"clock-reply",attempt:"round",data:[100,100+up],v:"",room:""},false)
        now.mockReturnValue(1000+down)
        expect(guest.hostAge(1000,"upper")).toBe(220)
        events.resetAudio(3)
        events.revealAudio(4,new Set(actors))
        const e={action:"action",index:0,event:"massCollapse",occurrence:8,point:{x:50,y:20},world:4,sentAt:1000,
            decision:{key:"massCollapse",occurrence:8,at:999}}
        events.receive({...e,world:3,seq:1})
        events.receive({...e,seq:2,sentAt:500,decision:{...e.decision,at:499}})
        events.receive({...e,seq:3,decision:undefined})
        expect(a.play).not.toHaveBeenCalled()
        events.receive({...e,seq:4})
        expect(a.play).toHaveBeenCalledOnce()
        events.resetAudio(4)
        expect(a.play.mock.calls[0][4].valid()).toBe(false)
    }finally{now.mockRestore();events.dispose()}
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
