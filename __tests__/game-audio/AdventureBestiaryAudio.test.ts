import { it, expect, vi } from "vitest"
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
import { AdventureAudioGroups } from "../../src/game/systems/Audio/BestiaryMetrics"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

it("limita o disparo pelo primeiro quadro posterior e preserva a identidade da invocação e a derrota",()=>{
    const {scene}=createCombatArena()
    const actor=MonsterRegistry.create("skeleton_archer",scene)
    actor.visible=true
    const play=vi.fn(), resetRemoteAudio=vi.fn()
    Object.assign(scene,{audioDirector:{play,resetRemoteAudio,canHear:()=>true}})
    const sprite=new EventEmitter() as unknown as Phaser.GameObjects.Sprite
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[actor],new Map(),vi.fn(),()=>1,
        id=>id==="summon:1",()=>sprite)
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    try {
        const seen=new Set([actor])
        replica.revealAudio(41,seen)
        replica.revealAudio(43,seen)
        const event={action:"action",index:0,world:42,seq:1,event:"boneBow",point:{x:1,y:2}}
        clock.mockReturnValue(1150)
        replica.receive(event)
        expect(play).toHaveBeenCalledOnce()
        clock.mockReturnValue(1201)
        replica.revealAudio(44,seen)
        replica.receive({...event,seq:2})
        expect(play).toHaveBeenCalledOnce()
        replica.receive({...event,seq:3,world:44,event:"stepBone",summon:"summon:1"})
        expect(play.mock.calls[1][4].summon).toBe(sprite)
        replica.receive({...event,seq:4,world:44,event:"death",victim:0})
        replica.resetAudio(45,true)
        expect(play.mock.calls[2][0]).toBe("death")
        expect(resetRemoteAudio).toHaveBeenCalledWith(true)
    } finally { clock.mockRestore(); replica.dispose() }
})

it("não revela cancelamentos ocultos nem duplica a interrupção de um aviso publicado",()=>{
    const {scene}=createCombatArena()
    const actor=MonsterRegistry.create("skeleton_cryomancer",scene)
    Object.assign(scene,{children:{list:[]},events:new EventEmitter()})
    const send=vi.fn()
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,[actor],new Map(),vi.fn())
    scene.events.emit("adventure-audio-stop",1)
    expect(send).not.toHaveBeenCalled()
    actor.visible=true
    scene.events.emit("adventure-action",actor,"snowWarning",{x:1,y:2},false,undefined,2)
    scene.events.emit("adventure-audio-stop",2)
    scene.events.emit("adventure-audio-stop",2)
    expect(send.mock.calls.map(c=>c[1])).toMatchObject([
        {event:"snowWarning",occurrence:2,seq:1},{stopCue:true,occurrence:2,seq:2},
    ])
    host.dispose()
})

it.each(["guard:3:2:1","half:3:2:1","king:slime:2","king:summon:2"])("aguarda índice registrado e quadro visível de %s",id=>{
    const {scene}=createCombatArena()
    const play=vi.fn(),cancelCue=vi.fn()
    Object.assign(scene,{audioDirector:{play,cancelCue,canHear:()=>true}})
    const root=MonsterRegistry.create("slime",scene)
    const unit=MonsterRegistry.create(id.startsWith("guard")?"skeleton":"slime",scene)
    const actors=[root]
    unit.id=id
    unit.visible=true
    const groups=new AdventureAudioGroups()
    groups.register(root,"3:2",{})
    expect(groups.resolve(unit)).toBe(id.startsWith("king:")?groups.resolve():groups.resolve(root))
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,actors,new Map(),vi.fn())
    const event={action:"action",index:1,world:2,seq:1,event:id.startsWith("guard")?"boneSlam":"gelSplit",point:{x:20,y:10}}
    replica.receive(event)
    expect(play).not.toHaveBeenCalled()
    actors.push(unit)
    replica.revealAudio(2,new Set([root,unit]))
    replica.receive(event)
    expect(play).toHaveBeenCalledTimes(1)
    unit.visible=false
    replica.receive({...event,seq:2})
    expect(play).toHaveBeenCalledTimes(1)
    replica.receive({...event,world:3,seq:3,occurrence:99,event:"snowWarning"})
    replica.receive({action:"action",index:0,world:3,seq:4,occurrence:99,stopCue:true})
    expect(cancelCue).toHaveBeenCalledWith(99)
    unit.visible=true
    replica.revealAudio(3,new Set(actors))
    expect(play).toHaveBeenCalledTimes(1)
    replica.resetAudio()
    replica.receive({...event,seq:5})
    expect(play).toHaveBeenCalledTimes(1)
    replica.dispose()
})
