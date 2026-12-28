import { it, expect, vi, afterEach } from "vitest"
import { EventEmitter } from "node:events"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { fixture } from "../support/audioFixture"
import { budget } from "../../src/game/systems/Audio/AudioMixer"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { announce } from "../../src/game/systems/Audio/CombatAudio"
import { underworldStrike } from "../../src/game/systems/MonsterAttacks/UnderworldStrike"

afterEach(()=>{AudioDirector.current?.dispose();vi.restoreAllMocks();vi.unstubAllGlobals()})

it("aceita reação do Espectro apenas para o clone visível e vinculado ao atacante",()=>{
    const {scene}=createCombatArena()
    const master=CharacterRegistry.create("chichi",scene,"hero")
    const clone=CharacterRegistry.create("chichi",scene,"summon:2")
    clone.master=master
    clone.id="summon:2"
    const target=MonsterRegistry.create("wraith",scene)
    master.visible=clone.visible=target.visible=true
    const actors=[master,target],send=vi.fn(),play=vi.fn()
    Object.assign(scene,{floor:1,children:{list:[]},events:new EventEmitter(),audioDirector:{play,canHear:()=>true}})
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const replica=new AdventureCombatEvents(scene,{host:false,hostAge:()=>0} as unknown as AdventureSession,actors,new Map(),vi.fn(),
        ()=>1,(id,index)=>id===clone.id && actors[index]===clone.master && clone.visible)
    replica.revealAudio(1,new Set(actors))
    scene.events.emit("adventure-action",clone,"wraithHit",{x:1,y:2},false,target)
    const packet=send.mock.calls.at(-1)![1]
    expect(packet).toMatchObject({summon:clone.id,index:0,victim:1})
    replica.receive(packet)
    expect(play.mock.calls[0][4].victim).toBe(target)
    expect(play.mock.calls[0][4].valid()).toBe(true)
    replica.receive({...packet,seq:2,event:"lichHit"})
    replica.receive({...packet,seq:3,summon:"summon:3"})
    clone.visible=false
    expect(play.mock.calls[0][4].valid()).toBe(false)
    replica.receive({...packet,seq:4})
    expect(play).toHaveBeenCalledOnce()
    host.dispose();replica.dispose()
})

it.each(["infernal_brute","wraith"])("%s: o segundo herói ameaçado ganha prioridade local com o canal cheio",name=>{
    const {scene,addPlayer,addEnemy}=createCombatArena()
    const actor=addEnemy(MonsterRegistry.create(name,scene),10,10)
    const first=addPlayer(CharacterRegistry.create("frank",scene,"one"),25,10)
    const second=addPlayer(CharacterRegistry.create("frank",scene,"two"),26,10)
    actor.visible=first.visible=second.visible=true
    const actors=[actor,first,second],send=vi.fn()
    const {director,actor:local}=fixture()
    const mixer=director.mixer!
    vi.spyOn(mixer.cache,"ready").mockReturnValue({} as AudioBuffer)
    Object.assign(scene,{floor:1,children:{list:[]},events:new EventEmitter(),audioDirector:{
        hero:first,canHear:()=>true,emit:(...args:unknown[])=>scene.events.emit("adventure-action",args[2],args[0],args[1],...args.slice(3))
    }})
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const strike=underworldStrike(actor,first,true)!
    announce(actor,strike,[first,second])
    const packet=send.mock.calls.at(-1)![1]
    expect(packet).toMatchObject({victim:1,recipients:[1,2]})
    host.dispose()
    Object.assign(local,{visible:true,team:second.team})
    actors[2]=local
    scene.audioDirector=director
    const replica=new AdventureCombatEvents(scene,{host:false,hostAge:()=>0} as unknown as AdventureSession,actors,new Map(),vi.fn())
    replica.revealAudio(1,new Set(actors))
    for(let i=0;i<budget.combat;i++){
        const key=(["lichGuard","lichStaff","demonClaw","wraithBolt","bruteSwing","bruteHit"] as const)[i%6]
        director.play(key,{x:200*i,y:1},actor)
    }
    expect(mixer.voices.size).toBe(budget.combat)
    const play=vi.spyOn(director,"play")
    replica.receive(packet)
    expect(play.mock.calls[0][4]?.victim).toBe(local)
    expect([...mixer.voices].find(v=>v.key===packet.event)?.priority).toBe(1)
    local.visible=false
    expect(play.mock.calls[0][4]?.valid?.()).toBe(false)
    replica.dispose()
})

it("replica somente após visão aceita, preserva vítima e rejeita duplicata, fases, ator falso e mundo antigo",()=>{
    const {scene}=createCombatArena()
    const actor=MonsterRegistry.create("wraith",scene),hero=MonsterRegistry.create("skeleton",scene)
    const actors=[actor,hero]
    actor.visible=hero.visible=true
    const play=vi.fn(),send=vi.fn(),cancelCue=vi.fn()
    Object.assign(scene,{floor:1,children:{list:[]},events:new EventEmitter(),audioDirector:{play,hero,cancelCue,canHear:()=>true}})
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn(),()=>3)
    const hostAge=vi.fn(()=>0)
    const replica=new AdventureCombatEvents(scene,{host:false,hostAge} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const point={x:1,y:2}
    scene.events.emit("adventure-action",actor,"wraithBolt",point,false,hero)
    const packet=send.mock.calls.at(-1)![1]
    expect(packet.victim).toBe(1)
    replica.receive(packet)
    expect(play).not.toHaveBeenCalled()
    replica.revealAudio(3,new Set(actors))
    expect(play.mock.calls[0][4].victim).toBe(hero)
    expect(play.mock.calls[0][4].valid()).toBe(true)
    replica.receive(packet)
    for(const [i,event] of ["magma-warning","haunting","bruteSwing","lichGuard","wraithBolt"].entries())
        replica.receive({...packet,event,seq:i+2,victim:undefined})
    expect(play).toHaveBeenCalledOnce()
    replica.receive({...packet,seq:7,event:"spectralDraw",occurrence:9})
    replica.receive({action:"action",index:0,seq:8,world:3,stopCue:true,occurrence:9})
    expect(cancelCue).toHaveBeenCalledWith(9)
    hero.visible=false
    expect(play.mock.calls[0][4].valid()).toBe(false)
    hero.visible=true
    hostAge.mockReturnValue(500)
    replica.receive({...packet,seq:9})
    hostAge.mockReturnValue(0)
    replica.receive({...packet,seq:10,floor:0})
    replica.resetAudio(4)
    replica.receive({...packet,seq:11})
    expect(play).toHaveBeenCalledTimes(2)
    replica.dispose();host.dispose()
})
it("só confirma o guarda do Lich correspondente e visível",()=>{
    const {scene}=createCombatArena()
    const king=MonsterRegistry.create("lich",scene),guard=MonsterRegistry.create("skeleton",scene)
    king.id="king";guard.id="king:summon:1"
    king.visible=guard.visible=true
    const actors=[king,guard]
    const play=vi.fn()
    Object.assign(scene,{floor:1,audioDirector:{play,canHear:()=>true}})
    const replica=new AdventureCombatEvents(scene,{host:false,hostAge:()=>1} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const packet={action:"action",event:"lichGuard",index:0,victim:1,point:{x:1,y:2},sentAt:10,world:3,floor:1}
    replica.revealAudio(3,new Set(actors))
    replica.receive({...packet,seq:1})
    expect(play).not.toHaveBeenCalled()
    guard.master=king
    replica.receive({...packet,seq:2})
    expect(play).toHaveBeenCalledOnce()
    guard.visible=false
    expect(play.mock.calls[0][4].valid()).toBe(false)
    replica.dispose()
})
