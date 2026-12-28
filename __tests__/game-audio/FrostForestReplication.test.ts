import {it,expect,vi} from "vitest"
import {AdventureFrostForestAudio} from "../../src/game/systems/Adventure/Multiplayer/AdventureFrostForestAudio"
import {bindingByTarget} from "../../src/game/systems/Audio/FrostForestAudio"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import {createCombatArena} from "../support/combatArena"
import {MonsterRegistry} from "../../src/game/creature/monsters/MonsterRegistry"

it("confirma ataque uma vez com vítima local e rejeita atraso e ator incorreto",()=>{
    const {scene}=createCombatArena()
    const wolf=MonsterRegistry.create("forest_wolf",scene)
    const hero=MonsterRegistry.create("skeleton",scene)
    wolf.visible=hero.visible=true
    const play=vi.fn()
    const session={host:false,hostAge:vi.fn(()=>10)}
    Object.assign(scene,{audioDirector:{hero,play,canHear:()=>true}})
    const replica=new AdventureCombatEvents(scene,session as never,[wolf,hero],new Map(),vi.fn())
    replica.revealAudio(2,new Set([wolf,hero]))
    const e={index:0,victim:1,action:"action",world:2,sentAt:2,seq:1,point:{x:4,y:2},event:"bite-forest_wolf"}
    replica.receive(e)
    replica.receive(e)
    replica.receive({...e,seq:2,event:"bite-forest_spider"})
    replica.receive({...e,seq:3,victim:undefined})
    session.hostAge.mockReturnValue(240)
    replica.receive({...e,seq:4})
    expect(play).toHaveBeenCalledOnce()
    expect(play.mock.calls[0][4].victim).toBe(hero)
    expect(play.mock.calls[0][4].valid()).toBe(false)
    replica.dispose()
})

it("apenas sustenta ocorrências visíveis, confirmadas e no prazo",()=>{
    const actor={visible:true,active:true,health:1,rooted:true} as never
    const audioDirector={layer:vi.fn(),stopPersistent:vi.fn()}
    const combatClock={nowMs:0,speed:1}
    const replica=new AdventureFrostForestAudio({combatClock,audioDirector} as never,{hostAge:()=>10} as never,[actor])
    bindingByTarget.set(actor,{id:2,kind:"root",remaining:100})
    const frame=replica.capture()
    const seen=new Set([actor])
    replica.receive(frame)
    replica.reveal(seen)
    replica.receive(frame)
    replica.reveal(new Set())
    expect(audioDirector.stopPersistent).toHaveBeenCalledWith("bind:2")
    replica.reveal(seen)
    expect(audioDirector.layer.mock.calls.map(c=>c[0])).toEqual(["bind:2","bind:2"])
    combatClock.nowMs=91
    replica.reveal(seen)
    expect(audioDirector.layer).toHaveBeenCalledTimes(2)
    replica.receive()
    expect(audioDirector.layer.mock.calls[0][5]()).toBe(false)
})
