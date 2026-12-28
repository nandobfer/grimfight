import { expect,it,vi } from "vitest"
import { iceArena } from "./iceArena"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { sustain } from "../../src/game/systems/Audio/IceLightningAudio"

const guest=()=>({host:false,clockUncertaintyMs:0,hostAge:(sentAt:number)=>performance.now()-sentAt} as AdventureSession)

it("sondagem 20/400 ms: aceita entrega rápida após sincronizar e expira no limite superior",()=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const session=new AdventureSession(vi.fn())
    session.id="guest"
    session.lobby.attempt="round"
    const replica=new AdventureCombatEvents(a.scene,session,actors,new Map(),vi.fn())
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    try {
        session.spawned("map")
        replica.revealAudio(42,new Set(actors))
        const event={action:"action",event:"sparkJump",sentAt:5100,index:0,victim:1,seq:1,world:42,
            point:{x:50,y:20},step:1,occurrence:8}
        replica.receive(event)
        expect(a.play).not.toHaveBeenCalled()
        now.mockReturnValue(520)
        session["receive"]("host",{kind:"clock-reply",attempt:"round",data:[100,5120],v:"",room:""},false)
        expect(session.clockUncertaintyMs).toBe(210)
        now.mockReturnValue(1020)
        replica.revealAudio(43,new Set(actors))
        replica.receive({...event,world:43,seq:2,step:2,sentAt:6000})
        expect(a.play).toHaveBeenCalledOnce()
        expect(session.hostAge(6000)).toBe(0)
        expect(session.hostAge(6000,"upper")).toBe(40)
        const {valid}=a.play.mock.calls[0][4]
        now.mockReturnValue(1179)
        expect(valid()).toBe(true)
        now.mockReturnValue(1180)
        expect(valid()).toBe(false)
    } finally {now.mockRestore();replica.dispose()}
})

it("sondagem 10/120 ms: limita a idade na revelação e antes de iniciar a voz",()=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const session=new AdventureSession(vi.fn())
    session.id="guest"
    session.lobby.attempt="round"
    const replica=new AdventureCombatEvents(a.scene,session,actors,new Map(),vi.fn())
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    try {
        const send=vi.spyOn(session,"send")
        session.spawned("map")
        expect(send.mock.calls[0]).toEqual(["clock-probe",100])
        now.mockReturnValue(230)
        session["receive"]("host",{kind:"clock-reply",attempt:"round",data:[100,5110],v:"",room:""},false)
        expect(session.clockUncertaintyMs).toBe(65)
        const event={action:"action",event:"sparkJump",sentAt:6000,index:0,victim:1,seq:1,world:42,
            point:{x:50,y:20},step:1,occurrence:8}
        now.mockReturnValue(1100)
        replica.revealAudio(41,new Set([actors[0]]))
        replica.receive(event)
        now.mockReturnValue(1250)
        expect(session.hostAge(event.sentAt)).toBe(195)
        replica.revealAudio(42,new Set(actors))
        replica.receive({...event,seq:2,step:2})
        expect(a.play).not.toHaveBeenCalled()
        replica.receive({...event,seq:3,step:3,sentAt:6100})
        expect(a.play).toHaveBeenCalledOnce()
        const {valid}=a.play.mock.calls[0][4]
        expect(valid()).toBe(true)
        now.mockReturnValue(1290)
        expect(valid()).toBe(false)
    } finally {now.mockRestore();replica.dispose()}
})

it("quadro privado de reconexão não prolonga a validade do salto do anfitrião",()=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    const send=vi.fn()
    Object.assign(a.scene,{children:{list:[]}})
    const host=new AdventureCombatEvents(a.scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn(),()=>43)
    const session=guest()
    session.hostAge=sentAt=>performance.now()+5000-sentAt!
    const replica=new AdventureCombatEvents(a.scene,session,actors,new Map(),vi.fn())
    try {
        replica.revealAudio(41,new Set(actors))
        // 42 went only to the returning peer. Host clock is 5 s ahead.
        now.mockReturnValue(6040)
        a.scene.events.emit("adventure-action",actors[0],"sparkJump",{x:50,y:20},false,a.enemy,8,1)
        const event=send.mock.calls[0][1]
        now.mockReturnValue(1190)
        replica.revealAudio(44,new Set(actors))
        now.mockReturnValue(1290)
        replica.receive(event)
        expect(a.play).not.toHaveBeenCalled()
        expect(event).toMatchObject({world:43,sentAt:6040})
        replica.receive({...event,seq:2,sentAt:undefined})
        expect(a.play).not.toHaveBeenCalled()
        replica.receive({...event,seq:3,sentAt:6140,step:2})
        expect(a.play).toHaveBeenCalledOnce()
        const {valid}=a.play.mock.calls[0][4]
        expect(valid()).toBe(true)
        now.mockReturnValue(1340)
        expect(valid()).toBe(false)
    } finally {now.mockRestore();host.dispose();replica.dispose()}
})

it("aceita o salto do quadro perdido só enquanto recente, visível e posterior à reconciliação",()=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const replica=new AdventureCombatEvents(a.scene,guest(),actors,new Map(),vi.fn())
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    try {
        const event={action:"action",event:"sparkJump",sentAt:1049,index:0,victim:1,seq:1,world:42,point:{x:50,y:20},step:1,occurrence:8}
        replica.revealAudio(41,new Set(actors))
        now.mockReturnValue(1100)
        replica.revealAudio(43,new Set(actors))
        now.mockReturnValue(1110)
        replica.receive(event)
        replica.receive(event)
        expect(a.play).toHaveBeenCalledOnce()
        expect(a.play.mock.calls[0][4]).toMatchObject({victim:a.enemy,step:1,occurrence:8})
        replica.revealAudio(43,new Set([actors[0]]))
        replica.receive({...event,seq:2,step:2})
        replica.revealAudio(43,new Set(actors))
        a.canHear.mockReturnValueOnce(false)
        replica.receive({...event,seq:3,step:3})
        now.mockReturnValue(1301)
        replica.revealAudio(44,new Set(actors))
        replica.receive({...event,seq:4,step:4})
        replica.resetAudio(44)
        replica.revealAudio(45,new Set(actors))
        replica.receive({...event,seq:5,world:44,step:5})
        expect(a.play).toHaveBeenCalledOnce()
    } finally {now.mockRestore()}
})

it.each([false,true])("preserva o prazo do salto após expirar o predecessor, com limpeza: %s",cleanup=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const replica=new AdventureCombatEvents(a.scene,guest(),actors,new Map(),vi.fn())
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    try {
        const observed=new Set(actors)
        replica.revealAudio(41,observed)
        now.mockReturnValue(1100)
        replica.revealAudio(43,observed)
        if(cleanup){
            now.mockReturnValue(1200)
            replica.revealAudio(45,observed)
        }
        const event={action:"action",event:"sparkJump",sentAt:1049,index:0,victim:1,seq:1,world:42,point:{x:50,y:20},step:1,occurrence:8}
        now.mockReturnValue(1205)
        replica.receive(event)
        expect(a.play).toHaveBeenCalledOnce()
        now.mockReturnValue(1250)
        replica.receive({...event,seq:2,step:2})
        expect(a.play).toHaveBeenCalledOnce()
    } finally {now.mockRestore()}
})

it("o sucessor atrasado não renova a confirmação do quadro perdido",()=>{
    const a=iceArena(),actors=[a.hero("statikk"),a.enemy]
    const replica=new AdventureCombatEvents(a.scene,guest(),actors,new Map(),vi.fn())
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    try {
        replica.revealAudio(41,new Set(actors))
        now.mockReturnValue(1400)
        replica.revealAudio(43,new Set(actors))
        now.mockReturnValue(1410)
        const event={action:"action",event:"sparkJump",sentAt:1050,index:0,victim:1,seq:1,world:42,point:{x:50,y:20},step:1,occurrence:8}
        replica.receive(event)
        expect(a.play).not.toHaveBeenCalled()
        replica.receive({...event,world:43,seq:2,step:2,sentAt:1390})
        expect(a.play).toHaveBeenCalledOnce()
    } finally {now.mockRestore()}
})

it("reconcilia pelo quadro observado sem reproduzir aberturas",()=>{
    const a=iceArena(),u=a.hero("ymir")
    const release=sustain(u,"novaWave",u,()=>.4)
    const frame=a.ice.capture([u])
    release()
    a.startPersistent.mockClear()
    a.stopPersistent.mockClear()
    Object.defineProperty(a.scene,"isAdventureReplica",{value:true})
    const observed=new Set([u])
    a.ice.apply(frame,[u],new Set())
    a.ice.apply([{...frame[0],progress:NaN}],[u],observed)
    expect(a.startPersistent).not.toHaveBeenCalled()
    a.ice.apply(frame,[u],observed)
    a.ice.apply(frame,[u],observed)
    expect(a.startPersistent).toHaveBeenCalledOnce()
    a.canHear.mockReturnValue(false)
    a.ice.sync()
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    a.ice.apply([], [u],observed)
    expect(a.emit).not.toHaveBeenCalled()
})
it("valida origem, vítima, ordem e índice do salto na réplica",()=>{
    const a=iceArena(),u=a.hero("statikk")
    const actors=[u,a.enemy]
    const replica=new AdventureCombatEvents(a.scene,guest(),actors,new Map(),vi.fn())
    replica.revealAudio(1,new Set(actors))
    const event={action:"action",event:"sparkJump",sentAt:performance.now(),index:0,victim:1,seq:1,world:2,point:{x:50,y:20},step:1,occurrence:8}
    replica.receive(event)
    replica.receive(event)
    replica.receive({...event,seq:2,victim:undefined})
    replica.receive({...event,seq:3,index:1})
    replica.receive({...event,seq:4,step:0})
    replica.resetAudio(3)
    replica.revealAudio(4,new Set(actors))
    replica.receive({...event,seq:5})
    expect(a.play).toHaveBeenCalledOnce()
    expect(a.play.mock.calls[0][4]).toMatchObject({victim:a.enemy,step:1,occurrence:8})
})
