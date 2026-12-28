import {it,expect,vi} from "vitest"
import {EventEmitter} from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(target,k)=>k==="default"?runtime:k in target?Reflect.get(target,k):Reflect.get(runtime,k),has:()=>true,
}))
import {Game} from "../../src/game/scenes/Game"
import {ExpeditionRuntime} from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {createTowerAbilityArena} from "../support/towerAbilityArena"
import {bestiary,reaction,signature} from "../../src/game/systems/Audio/BestiaryAudio"
import {attackFrame,confirm} from "../../src/game/systems/Audio/CombatAudio"
import {profile} from "../../src/game/systems/Audio/CombatAudioProfiles"
import {BestiaryMovement} from "../../src/game/systems/Audio/BestiaryMovement"
import {nativeNames,speciesNames} from "../../src/game/systems/Audio/TempleAbyssAudioCatalog"
import {dungeons} from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import type {Creature} from "../../src/game/creature/Creature"
void Game

it("o convidado recebe do host sem mixer uma execução por vítima e descarta o histórico",()=>{
    const arena=createTowerAbilityArena()
    const actor=arena.spawn("seraph","enemy",200,200)
    const hero=arena.spawn("zombie","player",264,200)
    actor.visible=hero.visible=true
    const send=vi.fn(),play=vi.fn()
    const scene={state:"fighting",floor:1,events:new EventEmitter(),game:{events:new EventEmitter()}} as unknown as Game
    const host=new AdventureCombatEvents(scene,{host:true,send} as unknown as AdventureSession,[actor,hero],new Map(),vi.fn())
    const guestScene={floor:1,events:new EventEmitter(),audioDirector:{play,hero,canHear:()=>true}} as unknown as Game
    const guest=new AdventureCombatEvents(guestScene,{host:false,hostAge:()=>10} as unknown as AdventureSession,[actor,hero],new Map(),vi.fn())
    const director=new AudioDirector(scene,{hero,focus:()=>hero,sees:()=>true})
    director.emit("attack-seraph",actor,actor,false,hero)
    const packet=send.mock.calls[0][1]
    guest.receive(packet)
    guest.revealAudio(1,new Set([actor,hero]))
    guest.receive(packet)
    guest.receive({...packet,seq:2,floor:99})
    guest.receive({...packet,seq:3,event:"wings-warning"})
    guest.resetAudio(1)
    guest.receive({...packet,seq:4})
    expect(play).toHaveBeenCalledTimes(1)
    expect(play.mock.calls[0][4].victim).toBe(hero)
    expect(play.mock.calls[0][4].valid()).toBe(false)
    director.dispose()
    host.dispose()
    guest.dispose()
})

it.each(["seraph","devourer","skeleton_king"])("fúria de %s só na transição visível",name=>{
    const actor={name,visible:true,active:true}
    const play=vi.fn()
    const boss={enraged:false}
    const runtime=Object.assign(Object.create(ExpeditionRuntime.prototype),{
        game:{audioDirector:{play}},flow:{phase:"battle"},group:{rotation:{carrier:actor}},boss,
        economy:{authority:true},sound:{cancel:vi.fn()},nativeAudio:{reveal:vi.fn()},pendingImpacts:new Map(),
    }) as ExpeditionRuntime
    runtime.afterReveal()
    expect(play).not.toHaveBeenCalled()
    boss.enraged=true
    runtime.afterReveal()
    runtime.afterReveal()
    expect(play.mock.calls).toEqual([[name==="skeleton_king"?"kingRage":`${name}Rage`,actor,actor]])
})

it.each(["livre","raiz","congelamento","morte","fim"])("Salto da Fenda na Torre: %s",condition=>{
    const arena=createTowerAbilityArena()
    const actor=arena.spawn("abyssal_crawler","enemy",200,200)
    const hero=arena.spawn("zombie","player",264,200)
    actor.visible=hero.visible=true
    const play=vi.fn((_k,_point,_actor,_volley,o)=>{o.started?.();return {stop:vi.fn()}})
    Object.defineProperty(arena.scene,"appearance",{value:{theme:"abyssal-void"}})
    Object.assign(arena.scene,{audioDirector:{hero,play,emit:vi.fn(),sees:()=>true,canHear:()=>true,
        audible:()=>true,dungeonMetric:vi.fn()}})
    const cast=arena.untilCast(actor)!
    expect(play.mock.calls[0][0]).toBe("abyssal_crawler-warning")
    if(condition==="raiz")actor.rooted=true
    if(condition==="congelamento")actor.emit("frozen")
    if(condition==="morte")actor.emit("died")
    if(condition==="fim"){
        arena.scene.state="idle"
        arena.scene.events.emit("gamestate","idle")
    }
    arena.advance(cast.strike!.duration+32)
    expect(play.mock.calls.filter(c=>c[0]==="abyssal_crawler-burst")).toHaveLength(condition==="livre"?1:0)
    expect(play.mock.calls[0][4].valid()).toBe(false)
})

it("mantém Slime e a coleção S04; cobre as quatro habilidades e os dois chefes",()=>{
    const themes=[dungeons["celestial-temple"],dungeons["abyssal-void"]]
    const common=themes.flatMap(t=>[...t.family]).filter(n=>n!=="slime")
    expect(Object.keys(nativeNames).sort()).toEqual(common.sort())
    expect(Object.keys(speciesNames).sort()).toEqual([...common,...themes.map(t=>t.boss)].sort())
    expect(signature("slime")).toBe(bestiary.get("slime"))
    expect(reaction("slime",true)).toBe("gelCrit")
})
it.each(Object.keys(speciesNames))("%s: distância, execução, reação, defesas e morte",name=>{
    const emit=vi.fn(),clock={nowMs:0}
    const scene={state:"fighting",audioDirector:{emit},combatClock:clock}
    const victim={name:"maximus",scene} as unknown as Creature
    const actor={name,scene,active:true,health:10,target:victim,x:0,y:0,control:{},body:{velocity:{x:100,y:0}}} as unknown as Creature
    const movement=new BestiaryMovement()
    for(const x of [0,10,20,300]){actor.x=x;clock.nowMs+=100;movement.update(actor)}
    expect(emit.mock.calls.map(c=>c[0])).toEqual([`step-${name}`])
    attackFrame(actor,victim,"attacking1",vi.fn())()
    expect(emit).toHaveBeenCalledWith(`attack-${name}`,actor,actor,false,victim)
    for(const [type,absorbed,healthDamage] of [["normal",0,1],["block",0,0],["normal",1,0],["normal",1,1]] as const)
        confirm(victim,actor,{type,absorbed,healthDamage} as Parameters<typeof confirm>[2],false,true,"","normal")
    expect(emit.mock.calls.slice(-4).map(c=>c[0])).toEqual([`react-${name}`,"block","absorb","breach"])
    expect(profile(actor).death).toBe(`fall-${name}`)
})
