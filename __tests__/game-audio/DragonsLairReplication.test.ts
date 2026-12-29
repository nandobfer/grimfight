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
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { TempleAbyssAudio } from "../../src/game/systems/Audio/TempleAbyssAudio"
import { underworldStrike } from "../../src/game/systems/MonsterAttacks/UnderworldStrike"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { collectedGold } from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import { AdventureSpeciesAbility } from "../../src/game/systems/Adventure/AdventureSpeciesAbility"
import type { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"

afterEach(()=>{AudioDirector.current?.dispose();vi.restoreAllMocks();vi.unstubAllGlobals()})

it("aceita reação do Dragonete apenas para o clone visível e vinculado ao atacante",()=>{
    const {scene}=createCombatArena()
    const master=CharacterRegistry.create("chichi",scene,"hero")
    const clone=CharacterRegistry.create("chichi",scene,"summon:2")
    clone.master=master
    clone.id="summon:2"
    const target=MonsterRegistry.create("drake",scene)
    master.visible=clone.visible=target.visible=true
    const actors=[master,target],send=vi.fn(),play=vi.fn()
    Object.assign(scene,{floor:1,children:{list:[]},events:new EventEmitter(),audioDirector:{play,canHear:()=>true}})
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,actors,new Map(),vi.fn())
    const replica=new AdventureCombatEvents(scene,{host:false,hostAge:()=>0} as unknown as AdventureSession,actors,new Map(),vi.fn(),
        ()=>1,(id,index)=>id===clone.id && actors[index]===clone.master && clone.visible)
    replica.revealAudio(1,new Set(actors))
    scene.events.emit("adventure-action",clone,"drakeHit",{x:1,y:2},false,target)
    const packet=send.mock.calls.at(-1)![1]
    expect(packet).toMatchObject({summon:clone.id,index:0,victim:1})
    replica.receive(packet)
    expect(play.mock.calls[0][4].victim).toBe(target)
    expect(play.mock.calls[0][4].valid()).toBe(true)
    replica.receive({...packet,seq:2,event:"elderHit"})
    replica.receive({...packet,seq:3,summon:"summon:3"})
    replica.receive({...packet,seq:4,floor:2})
    clone.visible=false
    expect(play.mock.calls[0][4].valid()).toBe(false)
    replica.receive({...packet,seq:5})
    expect(play).toHaveBeenCalledOnce()
    host.dispose();replica.dispose()
})

it.each(["kobold_raider","kobold_bomber","drake"])("%s: retoma só a preparação contínua e confirma uma vez",name=>{
    const {scene,addEnemy,addPlayer}=createCombatArena()
    const actor=addEnemy(MonsterRegistry.create(name,scene),10,10)
    const hero=addPlayer(CharacterRegistry.create("frank",scene,"hero"),25,10)
    actor.visible=hero.visible=true
    const play=vi.fn((_key,_p,_a,_v,opts)=>{opts.started?.();return {stop:vi.fn()}})
    Object.defineProperty(scene,"isAdventureReplica",{value:true})
    Object.defineProperty(scene,"appearance",{value:{theme:"dragons-lair"}})
    Object.assign(scene,{floor:1,combatClock:new CombatClock(),audioDirector:{
        play,hero,sees:()=>true,canHear:()=>true,audible:()=>true,dungeonMetric:vi.fn()
    }})
    const audio=new TempleAbyssAudio()
    const s=underworldStrike(actor,hero,true)!
    s.remaining=s.duration/2
    s.commonSequence=1
    Object.assign(actor,{control:{warning:s}})
    const hear=(full=false)=>{audio.observe(actor,s,full,0);audio.reveal()}
    hear()
    expect(play.mock.calls[0][4]).toMatchObject({priority:1,victim:hero})
    actor.visible=false
    audio.observe(actor,undefined,false,0);audio.reveal()
    actor.visible=true
    hear()
    hear(true)
    const count=(phase:string)=>play.mock.calls.filter(c=>c[0]===`${name}-${phase}`).length
    expect(count("warning")).toBe(1)
    expect(count("build")).toBe(3)
    audio.confirm(actor,1,0,s.origin);audio.reveal()
    audio.confirm(actor,1,0,s.origin);audio.reveal()
    expect(count("burst")).toBe(1)
    audio.confirm(actor,2,900,s.origin);audio.reveal()
    expect(count("burst")).toBe(1)
    actor.visible=false
    audio.confirm(actor,2,0,s.origin);audio.reveal()
    expect(count("burst")).toBe(1)
    actor.visible=true
    audio.reveal()
    expect(count("burst")).toBe(2)
    audio.clear(100)
    audio.confirm(actor,3,10,s.origin,hero,99)
    audio.reveal()
    expect(count("burst")).toBe(2)
})

it("ouro V1 só acompanha o recibo incremental, inclusive rateio zero",()=>{
    const receipt={revision:2,share:0,pooled:true}
    expect(collectedGold(receipt,1)).toBe(true)
    expect(collectedGold(receipt,2)).toBe(false)
    expect(collectedGold({...receipt,full:true},1)).toBe(false)
})

it.each(["kobold_raider","kobold_bomber","drake"])("%s: o host usa uma sequência para o som e o FX",name=>{
    const {scene,addEnemy,addPlayer}=createCombatArena()
    const actor=addEnemy(MonsterRegistry.create(name,scene),10,10)
    const hero=addPlayer(CharacterRegistry.create("frank",scene,"hero"),25,10)
    actor.visible=hero.visible=true
    Object.defineProperty(scene,"appearance",{value:{theme:"dragons-lair"}})
    const events=new EventEmitter(),fx=vi.fn(),play=vi.fn(),emit=vi.fn()
    events.on("common-impact",fx)
    const clock=new CombatClock()
    Object.assign(scene,{events,combatClock:clock,audioDirector:{
        play,emit,hero,sees:()=>true,canHear:()=>true,audible:()=>true,dungeonMetric:vi.fn()
    }})
    const ability=new AdventureSpeciesAbility(actor,{geo:[]} as unknown as DungeonNavigation,()=>true)
    const step=()=>ability.step(clock.nowMs,true,15,hero,[hero],false)
    expect(step()).toBe(true)
    const s=ability.warning!
    expect(s.commonSequence).toBeGreaterThan(0)
    expect(play.mock.calls[0][0]).toBe(`${name}-warning`)
    expect(emit.mock.calls.some(c=>c[0].startsWith("ready-"))).toBe(false)
    hero.x+=600
    clock.advance(s.duration)
    step()
    expect(fx).toHaveBeenCalledOnce()
    expect(fx.mock.calls[0][1]).toBe(s)
    expect(play.mock.calls.filter(c=>c[0]===`${name}-burst`)).toHaveLength(1)
    expect(emit.mock.calls.some(c=>c[0]==="evade")).toBe(true)
})
