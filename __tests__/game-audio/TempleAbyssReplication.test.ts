import {afterEach,it,expect,vi} from "vitest"
import {EventEmitter} from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(target,k)=>k==="default"?runtime:k in target?Reflect.get(target,k):Reflect.get(runtime,k),has:()=>true,
}))
import "../../src/game/scenes/Game"
import {ExpeditionRuntime} from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import {AdventureReplication} from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import {Sequence} from "../../src/game/systems/Adventure/Multiplayer/AdventurePrediction"
import {AdventureSpeciesAbility} from "../../src/game/systems/Adventure/AdventureSpeciesAbility"
import {legacyBossPlan} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import {createTowerAbilityArena} from "../support/towerAbilityArena"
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
    const party={humans:[{unit:hero as Creature,encounter:{playerId:"guest"}}]}
    return {wire,s,actor,hero,clock,play,party,replica:new TempleAbyssAudio()}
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
    const {actor,replica:host,s,party}=setup("void_watcher")
    const send=vi.fn()
    const session={send} as unknown as AdventureSession
    host.queueImpact(actor,4,1,s)
    actor.visible=false
    host.publish(session,1,party)
    host.queueImpact(actor,4,1,s)
    actor.visible=true
    host.publish(session,1,party)
    expect(send).not.toHaveBeenCalled()
    host.queueImpact(actor,5,1,s)
    host.publish(session,1,party)
    host.publish(session,1,party)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith("common-impact",expect.objectContaining({actor:"enemy",sequence:5,species:actor.name,floor:1}),false,"guest")
})
it("confirmação confiável → quadro N+1 sem aviso → N rejeitado: uma ruptura no ponto anunciado",()=>{
    const now=vi.spyOn(performance,"now").mockReturnValue(100)
    const {actor,replica,play,party,hero}=setup("void_watcher")
    actor.control!.warning=undefined
    let wire:Strike
    const send=vi.fn()
    const local=party.humans[0]
    Object.assign(hero,{x:45,y:28,takeDamage:vi.fn()})
    const other=Object.assign({...hero},{takeDamage:vi.fn()}) as unknown as Creature
    party.humans.push({unit:other,encounter:{playerId:"other"}})
    const arena=createTowerAbilityArena()
    Object.assign(arena.scene,{events:new EventEmitter()})
    const watcher=arena.spawn("void_watcher","enemy",10,28)
    watcher.id=actor.id
    watcher.visible=true
    type Args=ConstructorParameters<typeof ExpeditionRuntime>
    const nav={geo:{doors:[],nearby:()=>[],interaction:{elements:[]},map:{room:()=>({x:5,y:5})}}} as unknown as Args[2]
    const host=new ExpeditionRuntime(arena.scene,{floor:1,theme:"abyssal-void"} as Args[1],nav,
        {...party,warn:vi.fn(),people:party.humans.map(p=>({...p,pilot:"maximus"}))} as unknown as Args[3],
        {authority:{}} as Args[4],{send,id:"host"} as unknown as AdventureSession,{} as Args[6],vi.fn(),legacyBossPlan("abyssal-void"))
    try {
        Object.assign(arena.scene,{audioDirector:{sees:()=>true,audible:()=>false}})
        const ability=new AdventureSpeciesAbility(watcher,nav,(_,target)=>target!==other)
        const step=(at:number)=>ability.step(at,true,35,local.unit,[local.unit,other],false)
        expect(step(0)).toBe(true)
        wire=structuredClone(wireWarning(ability.warning)!)
        expect(step(wire.duration)).toBe(true)
        expect(local.unit.takeDamage).toHaveBeenCalledOnce()
        expect(other.takeDamage).not.toHaveBeenCalled()
        expect(send).not.toHaveBeenCalled()
        host.afterReveal()
        expect(send).toHaveBeenCalledTimes(2)
    } finally {
        host.dispose()
    }
    const [kind,data]=send.mock.calls[0]
    expect(kind).toBe("common-impact")
    expect(data).toEqual({actor:"enemy",species:"void_watcher",floor:1,sequence:wire.commonSequence,sentAt:100,position:{x:45,y:28},heroHit:true})
    expect(send.mock.calls).toEqual([[kind,data,false,"guest"],[kind,{...data,heroHit:false},false,"other"]])
    const expedition=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        nativeAudio:replica,economy:{authority:false,local},config:{floor:1},flow:{phase:"explore"},
        session:{id:"guest",hostAge:(at:number)=>performance.now()-at},game:{enemyTeam:{getChildren:()=>[actor]}}
    }) as ExpeditionRuntime
    const applyWorld=vi.fn((frame:{warning?:Strike})=>{
        actor.control!.warning=frame.warning
        replica.observe(actor,frame.warning,false,0)
    })
    const net=Object.assign(Object.create(AdventureReplication.prototype),{
        ready:true,frames:new Sequence(),sight:{geo:{doors:[]}},applyWorld,
        combat:{noteAudioFrame:vi.fn()},fire:{receive:vi.fn()},forest:{receive:vi.fn()},
    })
    now.mockReturnValue(110)
    expedition.applyCommonImpact(data)
    const frame={actors:[],shots:[],doors:[],full:false}
    now.mockReturnValue(120)
    net.apply({...frame,seq:11},true)
    replica.reveal()
    expect(play.mock.calls.map(c=>c[0])).toEqual(["void_watcher-burst","void_watcher-tail"])
    expect(play.mock.calls[0][1]).toEqual(wire.points[0])
    expect(play.mock.calls[0][4].victim).toBe(hero)
    now.mockReturnValue(130)
    net.apply({...frame,seq:10,warning:wire},true)
    expect(applyWorld).toHaveBeenCalledTimes(1)
    expedition.applyCommonImpact(data)
    replica.reveal()
    expect(play).toHaveBeenCalledTimes(2)
})
it("não expõe o ponto oculto do Olhar e rejeita posições inválidas ou invisíveis no convidado",()=>{
    const {actor,wire,replica,play,party}=setup("void_watcher")
    const send=vi.fn()
    vi.spyOn(actor.scene.audioDirector!,"sees").mockReturnValue(false)
    replica.queueImpact(actor,4,1,wire)
    replica.publish({send} as unknown as AdventureSession,1,party)
    expect(send).not.toHaveBeenCalled()
    replica.confirm(actor,4,10,{x:Infinity,y:1})
    replica.confirm(actor,4,10,wire.points[0])
    replica.reveal()
    expect(play).not.toHaveBeenCalled()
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
