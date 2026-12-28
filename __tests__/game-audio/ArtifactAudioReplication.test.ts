import {it,vi,expect} from "vitest"
import {iceArena} from "./iceArena"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {activate} from "../../src/game/systems/Audio/ArtifactAudio"
import {EventEmitter} from "node:events"

it("anfitrião sem mixer transmite; convidado confere alvo, quadro, prazo, visibilidade e sequência",()=>{
    const a=iceArena(),actor=a.hero("reno"),actors=[actor,a.enemy],send=vi.fn()
    Object.assign(a.scene,{children:{list:[]},game:{events:new EventEmitter()},sound:{}})
    const host=new AdventureCombatEvents(a.scene,{host:true,send},actors,new Map(),vi.fn(),()=>42)
    const original=a.scene.audioDirector
    const director=a.scene.audioDirector=new AudioDirector(a.scene,{hero:actor,sees:()=>true,focus:()=>actor})
    const replica=new AdventureCombatEvents(a.scene,{host:false,hostAge:t=>performance.now()-t},actors,new Map(),vi.fn())
    try{
        activate(actor,"ludenstempest",a.enemy)
        const packet=send.mock.calls[0][1]
        expect(packet).toMatchObject({index:0,victim:1,world:42,occurrence:expect.any(Number)})
        a.scene.audioDirector=original
        expect(JSON.stringify(packet)).not.toContain("ludenstempest")
        replica.revealAudio(41,new Set(actors))
        replica.receive(packet)
        expect(a.play).not.toHaveBeenCalled()
        replica.revealAudio(42,new Set(actors))
        replica.receive(packet)
        replica.receive({...packet,seq:2,victim:undefined})
        replica.receive({...packet,seq:3,point:{x:NaN,y:1}})
        replica.receive({...packet,seq:4,sentAt:performance.now()-999})
        replica.receive({...packet,seq:5,occurrence:0})
        expect(a.play.mock.calls[0][0]).toBe("ludenstempest")
        expect(a.play.mock.calls[0][4].victim).toBe(a.enemy)
        a.enemy.visible=false
        expect(a.play.mock.calls[0][4].valid()).toBe(false)
        replica.receive({...packet,seq:6})
        a.enemy.visible=true
        replica.resetAudio(42)
        replica.receive({...packet,seq:7})
        expect(a.play).toHaveBeenCalledOnce()
    }finally{host.dispose();replica.dispose();director.life.dispose()}
})
