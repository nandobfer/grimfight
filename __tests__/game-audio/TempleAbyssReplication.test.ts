import {afterEach,it,expect,vi} from "vitest"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import {TempleAbyssAudio,markNative,wireWarning,bodyAction} from "../../src/game/systems/Audio/TempleAbyssAudio"
import type {Creature} from "../../src/game/creature/Creature"
import {nativeNames} from "../../src/game/systems/Audio/TempleAbyssAudioCatalog"
import type {Strike} from "../../src/game/systems/MonsterAttacks/StrikeGeometry"

afterEach(()=>vi.restoreAllMocks())
function setup(name:keyof typeof nativeNames){
    const hero={x:2,y:3,health:1,active:true,visible:true}
    const clock={speed:1,nowMs:0}
    const play=vi.fn((_key,_p,_a,_v,o)=>{o.started?.();return {stop:vi.fn()}})
    const audio={play,hero,audible:()=>true,canHear:()=>true,sees:()=>true,dungeonMetric:vi.fn()}
    const actor={...hero,id:"enemy",name,abilityName:nativeNames[name],control:{},scene:{floor:1,audioDirector:audio,combatClock:clock,
        isAdventureReplica:true,appearance:{theme:"abyssal-void"}}} as unknown as Creature
    const s:Strike={kind:0,origin:{x:0,y:0},length:20,radius:15,angle:0,points:[hero],duration:700,
        remaining:600,name:actor.abilityName,landing:{x:5,y:6}}
    markNative(s,4)
    const wire=wireWarning(s)!
    actor.control!.warning=wire
    return {wire,s,actor,hero,clock,play,replica:new TempleAbyssAudio()}
}
it.each(Object.keys(nativeNames) as (keyof typeof nativeNames)[])("%s: omissão, retorno, vítima e confirmação única",name=>{
    const {actor,hero,wire,s,replica,play,clock}=setup(name)
    expect(structuredClone(s).commonSequence).toBeUndefined()
    replica.observe(actor,wire,false,100)
    replica.reveal(20)
    expect(play.mock.calls[0][4].victim).toBe(hero)
    expect(play.mock.calls[1][4].timing().duration).toBeCloseTo(.5)
    actor.visible=false
    replica.reveal()
    actor.visible=true
    clock.nowMs=200
    replica.observe(actor,wire,false,0)
    replica.reveal()
    expect(play.mock.calls.at(-1)![4].timing().duration).toBeCloseTo(.3)
    replica.confirm(actor,3,10)
    replica.confirm(actor,4,10)
    replica.confirm(actor,4,10)
    replica.reveal()
    expect(play.mock.calls.map(c=>c[0])).toEqual(["warning","build","build","burst","tail"].map(p=>`${name}-${p}`))
    if(name==="abyssal_crawler")expect(play.mock.calls[3][1]).toEqual(s.landing)
    replica.clear()
    expect(play.mock.calls.at(-1)![4].valid()).toBe(false)
})
it("o host só publica ao grupo o impacto visível após a revelação do quadro",()=>{
    const {actor,replica:host}=setup("void_watcher")
    const send=vi.fn()
    const session={send} as unknown as AdventureSession
    host.queueImpact(actor,4,1)
    actor.visible=false
    host.publish(session,1)
    host.queueImpact(actor,4,1)
    actor.visible=true
    host.publish(session,1)
    expect(send).not.toHaveBeenCalled()
    host.queueImpact(actor,5,1)
    host.publish(session,1)
    host.publish(session,1)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith("common-impact",expect.objectContaining({actor:"enemy",sequence:5,species:actor.name,floor:1}))
})
it.each(["antes","entre"])("impacto %s os passos de observação e revelação só inicia ruptura e cauda",order=>{
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    const {actor,replica,wire,play}=setup("void_watcher")
    if(order==="antes")replica.confirm(actor,4,15)
    now.mockReturnValue(110)
    replica.observe(actor,wire,false,620)
    if(order==="entre")replica.confirm(actor,4,25)
    expect(play).not.toHaveBeenCalled()
    now.mockReturnValue(120)
    replica.reveal()
    replica.confirm(actor,4,35)
    replica.reveal()
    expect(play.mock.calls.map(c=>c[0])).toEqual(["void_watcher-burst","void_watcher-tail"])
})
it.each(["prazo","andar","sincronização","oculto"])("invalida confirmação antecipada: %s",reason=>{
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    const {actor,replica,wire,play}=setup("solar_construct")
    replica.confirm(actor,4,100)
    if(reason==="prazo")now.mockReturnValue(160)
    if(reason==="andar")actor.scene.floor++
    if(reason==="oculto")actor.visible=false
    replica.observe(actor,wire,reason==="sincronização",610)
    replica.reveal()
    expect(play).not.toHaveBeenCalled()
})
it("restaura só o trecho contínuo; descarta atraso, origem inválida e confirmação anterior",()=>{
    const {actor,wire,replica,play}=setup("solar_construct")
    replica.observe(actor,{...wire,origin:{x:Infinity,y:0}},false,0)
    replica.reveal()
    expect(play).not.toHaveBeenCalled()
    replica.observe(actor,wire,true,30)
    replica.reveal()
    replica.confirm(actor,4,320)
    replica.clear()
    replica.confirm(actor,4,0)
    expect(play.mock.calls.map(c=>c[0])).toEqual(["solar_construct-build"])
})
it("aceita só o corpo e o destinatário correspondentes pelo canal genérico",()=>{
    expect(bodyAction("step-seraph","seraph")).toBe(true)
    expect(bodyAction("attack-seraph","seraph","frank")).toBe(true)
    expect(bodyAction("react-seraph","frank","seraph")).toBe(true)
    expect(bodyAction("react-seraph","seraph","frank")).toBe(false)
    expect(bodyAction("attack-seraph","seraph")).toBe(false)
    for(const key of ["wings-warning","temple-walk","gravity-burst","fall-devourer"])
        expect(bodyAction(key,"seraph","seraph")).toBe(false)
})
