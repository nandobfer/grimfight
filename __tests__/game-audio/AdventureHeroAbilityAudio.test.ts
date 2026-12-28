import { it, expect, vi } from "vitest"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { EventEmitter } from "node:events"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import type { Lalatina } from "../../src/game/creature/classes/Lalatina"

it.each([false,true])("anúncio inicial após instalação da replicação e do áudio (save: %s)",saved=>{
    const {scene,addPlayer,frame}=createCombatArena()
    Object.defineProperty(scene,"usesBoard",{value:false})
    Object.assign(scene,{state:"idle",restoringAdventureParty:saved,events:new EventEmitter(),game:{events:new EventEmitter()},children:{list:[]}})
    Object.assign(scene,{audioDirector:undefined,sound:undefined})
    const l=CharacterRegistry.create("lalatina",scene,"lalatina") as Lalatina
    l.stance="front"
    addPlayer(l)
    l.visible=true
    l.onPlacementChange()
    const send=vi.fn()
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,[l],new Map(),vi.fn())
    Object.assign(scene,{state:"fighting",restoringAdventureParty:false})
    const director=new AudioDirector(scene,{hero:l,focus:()=>l,sees:()=>true})
    scene.audioDirector=director
    const play=vi.spyOn(director,"play")
    const emit=vi.spyOn(director,"emit")
    try{
        frame()
        l.onPlacementChange()
        frame()
        expect(emit.mock.calls.map(([key])=>key)).toEqual(saved?[]:["wardAura"])
        expect(play.mock.calls.filter(([key])=>key==="wardAura")).toHaveLength(saved?0:1)
        expect(send.mock.calls.filter(([,e])=>e.event==="wardAura")).toHaveLength(saved?0:1)
    }finally{director.dispose();host.dispose()}
})
it("anfitrião sem Web Audio envia uma oração coletiva e convidado escolhe o beneficiário local",()=>{
    const {scene,addPlayer}=createCombatArena()
    const actors=["melo","edno","frank"].map(k=>addPlayer(CharacterRegistry.create(k,scene,k)))
    actors.forEach(u=>u.visible=true)
    const events=new EventEmitter()
    Object.assign(scene,{events,game:{events:new EventEmitter()},sound:undefined,children:{list:[]}})
    const send=vi.fn()
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const director=new AudioDirector(scene,{hero:actors[0],focus:()=>actors[0],sees:()=>true})
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    try{
        director.emit("prayer",actors[1],actors[0],false,actors[1],undefined,undefined,actors.slice(1))
        const event=send.mock.calls.find(([,e])=>e.event==="prayer")?.[1]
        expect(event).toMatchObject({index:0,victim:1,recipients:[1,2]})
        const play=vi.fn()
        actors[2].x=310
        Object.assign(scene,{audioDirector:{hero:actors[2],play,canHear:(_:unknown,p:{x:number})=>p.x===310}})
        replica.revealAudio(1,new Set([actors[0],actors[2]]))
        replica.receive(event)
        replica.receive(event)
        expect(play.mock.calls[0][4].victim).toBe(actors[2])
        expect(play.mock.calls[0][1].x).toBe(310)
        replica.receive({...event,seq:event.seq+1,recipients:[1]})
        replica.revealAudio(2,new Set([actors[0]]))
        replica.receive({...event,world:2,seq:event.seq+2})
        expect(play).toHaveBeenCalledOnce()
        // A barreira é a única camada persistente aceita como acontecimento.
        replica.revealAudio(3,new Set(actors))
        replica.receive({action:"action",index:1,event:"aegisHum",occurrence:9,seq:event.seq+3,world:3,point:{x:310,y:actors[2].y}})
        expect(play.mock.calls.at(-1)?.[0]).toBe("aegisHum")
    }finally{director.dispose();replica.dispose();host.dispose()}
})
it("confirma vítima visível, bloqueia contato sem vítima e descarta repetição e eventos antigos",()=>{
    const {scene}=createCombatArena()
    const actors=["silvia","edno"].map(k=>CharacterRegistry.create(k,scene,k))
    actors.forEach(u=>u.visible=true)
    const play=vi.fn(),cancelCue=vi.fn()
    Object.assign(scene,{audioDirector:{canHear:()=>true,play,cancelCue}})
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    try{
        replica.revealAudio(1,new Set(actors))
        const event={action:"action",index:0,event:"chainsLock",seq:1,world:1,victim:1,point:{x:12,y:20}}
        replica.receive(event)
        replica.receive(event)
        replica.receive({...event,seq:2,victim:undefined})
        replica.receive({...event,seq:3,event:"graveCut"})
        actors[1].visible=false
        replica.receive({...event,seq:4})
        expect(play).toHaveBeenCalledOnce()
        expect(play.mock.calls[0][4].victim).toBe(actors[1])
        actors[1].visible=true
        replica.receive({...event,seq:5,event:"chainsIn",occurrence:7})
        replica.receive({action:"action",index:0,world:2,seq:6,stopCue:true,occurrence:7})
        expect(cancelCue).toHaveBeenCalledWith(7)
        replica.resetAudio(3)
        replica.receive({...event,seq:7})
        expect(play).toHaveBeenCalledTimes(2)
        const layer={token:12,index:1,point:event.point}
        replica.restoreBarriers([layer,layer,{...layer,index:0,token:13}])
        replica.revealAudio(4,new Set([actors[0]]))
        expect(play).toHaveBeenCalledTimes(2)
        replica.revealAudio(5,new Set(actors))
        replica.revealAudio(6,new Set(actors))
        expect(play).toHaveBeenCalledTimes(3)
        expect(play.mock.calls[2][0]).toBe("aegisHum")
    }finally{replica.dispose()}
})
