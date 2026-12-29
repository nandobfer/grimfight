import { it,expect,vi,afterEach } from "vitest"
import { EventEmitter } from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
import { fixture,settle } from "../support/audioFixture"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { AdventureCombatEvents,bindingTimeoutMs } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import type { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { DungeonLayout,tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { wallContact } from "../../src/game/systems/Adventure/AdventureFlight"

afterEach(()=>{AudioDirector.current?.dispose();vi.restoreAllMocks();vi.unstubAllGlobals()})
it("expira a investida após perda de quadros mesmo com a conexão aberta",async()=>{
    const {director,actors,replica}=network()
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    const renew=()=>replica.reconcile([{id:1,key:"frostRush",owner:0,victim:1}],
        {minions:new Map()} as unknown as AdventureA10Events,new Set(actors))
    renew()
    director.physical.tick()
    await settle()
    const voice=[...director.mixer!.voices][0]
    expect(voice.key).toBe("frostRush")
    clock.mockReturnValue(bindingTimeoutMs/2)
    renew()
    clock.mockReturnValue(bindingTimeoutMs)
    director.physical.tick()
    expect(director.mixer!.voices.has(voice)).toBe(true)
    clock.mockReturnValue(bindingTimeoutMs*2)
    director.physical.tick()
    expect(director.physical.tracks.size).toBe(0)
    expect(director.mixer!.voices.size).toBe(0)
    replica.dispose()
})
function network(sees?:Parameters<typeof fixture>[0]){
    const {scene,actor,director}=fixture(sees)
    actor.visible=true
    const other=Object.assign(new EventEmitter(),{name:"rukia",visible:true,active:true,x:20,y:30}) as unknown as Creature
    const actors=[other,actor]
    const game=Object.assign(scene,{audioDirector:director}) as unknown as Game
    const replica=new AdventureCombatEvents(game,{host:false} as AdventureSession,actors,new Map(),vi.fn(),()=>2,()=>false)
    return {actor,actors,other,game,director,replica}
}
it("toca e replica a prata apenas na face exposta da porta fechada",async()=>{
    const map=new DungeonLayout(6,3,0)
    map.cells.fill(1)
    const door={id:1,gate:false,x:2*tile,y:tile,width:tile,height:tile}
    map.doors.push(door)
    const geo=new DungeonGeometry(map)
    const sight=new DungeonVisibility(geo)
    const origin={x:tile,y:1.5*tile}, beyond={x:4*tile,y:origin.y}
    const impact=(prev:typeof origin,position:typeof origin)=>
        wallContact({prev,position,width:0,height:0},geo.walls)!.impact
    const near=impact(origin,beyond),far=impact(beyond,origin)
    expect(sight.sees(origin,near)).toBe(false)
    const {game,actor,other,actors,director,replica}=network((p,surface)=>sight.sees(origin,p,surface))
    Object.assign(actor,origin)
    Object.assign(other,origin,{name:"vania"})
    const send=vi.fn()
    const host=new AdventureCombatEvents(game,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn(),()=>2)
    director.emit("silverWall",far,other)
    director.emit("silverHit",near,other,false,actor)
    director.emit("silverWall",near,other)
    await settle()
    expect(send).toHaveBeenCalledOnce()
    const event=send.mock.calls[0][1]
    expect(event).toMatchObject({event:"silverWall",point:near})
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["silverWall"])
    host.dispose()
    director.setAudition(true)
    director.setAudition(false)
    const play=vi.spyOn(director,"play")
    replica.revealAudio(2,new Set(actors))
    replica.receive({...event,point:far})
    expect(play).not.toHaveBeenCalled()
    replica.receive({...event,seq:event.seq+1})
    await settle()
    expect(play).toHaveBeenCalledExactlyOnceWith("silverWall",near,other,false,expect.anything())
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["silverWall"])
    replica.dispose()
})
it("transporta a vítima do anfitrião mudo, espera visibilidade e rejeita repetição e dados inválidos",async()=>{
    const {game,director,other,actors,actor,replica}=network()
    const send=vi.fn()
    const host=new AdventureCombatEvents(game,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn(),()=>2)
    const play=vi.spyOn(director,"play")
    director.setAudition(true)
    director.emit("rukiaCut",actor,other,false,actor)
    director.setAudition(false)
    const event=send.mock.calls[0][1]
    expect(event).toMatchObject({index:0,victim:1,event:"rukiaCut"})
    play.mockClear()
    replica.receive(event)
    replica.receive(event)
    expect(play).not.toHaveBeenCalled()
    replica.revealAudio(2,new Set(actors))
    await settle()
    expect(play).toHaveBeenCalledOnce()
    expect(play.mock.calls[0][4]?.victim).toBe(actor)
    expect([...director.mixer!.voices][0].priority).toBe(1)
    replica.receive({...event,seq:2,victim:undefined})
    replica.receive({...event,seq:3,index:1})
    replica.receive({...event,seq:4,point:{x:Infinity,y:1}})
    replica.receive({...event,seq:5,event:"frostRush"})
    replica.resetAudio(2)
    replica.revealAudio(3,new Set(actors))
    replica.receive({...event,seq:6})
    expect(play).toHaveBeenCalledOnce()
    host.dispose()
})
it("reconcilia a investida sem reiniciar, rejeita mestre errado e encerra na perda de visão",async()=>{
    const {director,other,actor,actors,replica}=network()
    const special={minions:new Map()} as unknown as AdventureA10Events
    const observed=new Set(actors)
    director.physical.follow("frostRush",other,other,actor)
    const bindings=replica.bindings()
    expect(bindings).toMatchObject([{owner:0,key:"frostRush",victim:1}])
    director.physical.reset()
    replica.reconcile(bindings,special,observed)
    director.physical.tick()
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
    const track=director.physical.tracks.get(bindings[0].id)
    replica.reconcile(bindings,special,observed)
    expect(director.physical.tracks.get(bindings[0].id)).toBe(track)
    replica.reconcile(bindings,special,new Set([other]))
    expect(director.mixer!.voices.size).toBe(0)
    other.name="chichi"
    replica.reconcile([{id:2,key:"kiDash",owner:0,victim:1,summon:"summon:2"}],special,observed)
    expect(director.physical.tracks.size).toBe(0)
})
