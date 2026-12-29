import { confirm, during } from "../../src/game/systems/Audio/CombatAudio"
import type { Cue } from "../../src/game/systems/Audio/AudioCatalog"
import {it,expect,vi,afterEach} from "vitest"
import { EventEmitter } from "node:events"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({__esModule:true},{
    get:(o,k)=>k==="default"?runtime:k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true,
}))
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"

import "../../src/game/scenes/Game"
import { AdventureReplication } from "../../src/game/systems/Adventure/Multiplayer/AdventureReplication"
import { ExpeditionRuntime } from "../../src/game/systems/Adventure/Expedition/ExpeditionRuntime"
import { AdventureExpedition } from "../../src/game/systems/Adventure/Expedition/AdventureExpedition"
import { Sequence } from "../../src/game/systems/Adventure/Multiplayer/AdventurePrediction"
import { CreatureCombat } from "../../src/game/creature/components/CreatureCombat"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { timing } from "../../src/game/systems/Audio/AdventureMusicState"
import { fixture,regionalFixture,settle } from "./musicFixture"
import { adventureCatalog } from "../../src/game/systems/Audio/AdventureMusicCatalog"
vi.mock("../../src/game/ui/DamageNumbers",()=>({showDamageText:vi.fn(),clearDamagePool:vi.fn()}))

afterEach(()=>{
    adventureCatalog.clear()
    vi.restoreAllMocks()
    AudioDirector.current?.dispose()
    vi.unstubAllGlobals()
})

const explore={phase:"explore",revision:1,shop:false,near:false,rage:false} as const
it.each([["necropolis","nightLord"],["abyssal-void","awakening"]] as const)(
    "%s: convidado distante prepara e descarta a entrada pelo voto recebido",async(theme,key)=>{
        const {ctx}=regionalFixture()
        const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
        const a=new AdventureMusic(theme,{} as Creature,vi.fn())
        const species=vi.fn(()=>"slime")
        const flow=new AdventureExpedition()
        const guest=Object.assign(Object.create(ExpeditionRuntime.prototype),{
            game:{},config:{floor:1},flow,economy:{},plan:{monster:"slime"},sound:{cancel:vi.fn()}
        }) as ExpeditionRuntime
        const receive=async(revision:number,ready?:string[])=>{
            guest.apply({floor:1,phase:"explore",revision,ready})
            a.tick(d,revision,revision,{...explore,revision,phase:guest.phase,voting:guest.voting},species)
            await settle()
        }
        await receive(1)
        expect(d.ready(key)).toBe(false)
        await receive(2,[])
        expect(flow.vote).toBeUndefined()
        expect(d.ready(key)).toBe(true)
        await receive(3,["host"])
        expect(d.ready(key)).toBe(true)
        await receive(4)
        expect(d.ready(key)).toBe(false)
        expect(species).not.toHaveBeenCalled()
        a.close()
    })
it("retoma o mesmo Lich após sincronização sem contar outro encontro",async()=>{
    const {ctx,context}=regionalFixture()
    const director=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const report=vi.fn()
    const music=new AdventureMusic("necropolis",{} as Creature,report)
    const frame={...explore,phase:"battle"} as const
    const sync=()=>music.tick(director,1,1,frame,()=>"lich")
    sync()
    await settle()
    context.currentTime=2
    sync()
    music.reset()
    sync()
    await settle()
    sync()
    expect(director.cursor("nightLord")).toBe(2)
    expect(report.mock.calls.filter(([key])=>key==="matched")).toHaveLength(1)
    music.close()
})
it("replica dano sombrio periódico de Dranho sem ataque básico, som ou retaliação",async()=>{
    const {ctx}=fixture()
    const director=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const clock={nowMs:0}
    const hero={visible:true,team:{}} as Creature,enemy={visible:true,team:{}} as Creature
    const music=new AdventureMusic("dark-dungeon",hero,vi.fn())
    const contact=vi.spyOn(music,"contact")
    const guest={events:new EventEmitter(),combatClock:clock,audioDirector:{canHear:()=>true,adventureMusic:music}} as unknown as Game
    const replica=new AdventureCombatEvents(guest,{host:false} as AdventureSession,[hero,enemy],new Map(),vi.fn())
    const emit=vi.fn(),send=vi.fn()
    const host={events:new EventEmitter(),state:"fighting",onHitFx:vi.fn(),audioDirector:{emit}} as unknown as Game
    const unit=(name:string)=>Object.assign(new EventEmitter(),{name,scene:host,control:{},team:{},visible:true,
        active:true,health:1000,armor:0,shield:0,armorPenetration:0}) as unknown as Creature
    const dranho=unit("dranho"),target=unit("skeleton")
    let world=0
    const authority=new AdventureCombatEvents(host,{host:true,send} as unknown as AdventureSession,
        [dranho,target],new Map(),vi.fn(),()=>world)
    const combat=new CreatureCombat(target)
    for(const at of [0,timing.confirm/2,timing.confirm,timing.confirm*1.5]){
        clock.nowMs=at
        world++
        combat.takeDamage(10,dranho,"dark",false,true,"Channel")
        const [kind,event]=send.mock.calls.at(-1)!
        expect(kind).toBe("combat")
        expect(event).toMatchObject({action:"impact",kind:"dark",attacker:0,index:1,world})
        replica.receive(event)
        replica.receive(event)
        replica.revealAudio(world,new Set(world===1?[hero]:[hero,enemy]))
        music.tick(director,at,at,explore,()=>"")
        await settle()
        if(world<4) expect(director.sounding("flight")).toBe(false)
    }
    expect(emit).not.toHaveBeenCalled()
    expect(contact).toHaveBeenCalledTimes(3)
    expect(contact).toHaveBeenLastCalledWith(clock.nowMs,hero,enemy)
    expect(director.sounding("flight")).toBe(true)
    replica.resetAudio(world)
    replica.revealAudio(world+1,new Set([hero,enemy]))
    replica.receive({...send.mock.calls.at(-1)![1],seq:20})
    replica.receive({...send.mock.calls.at(-1)![1],seq:21,attacker:9,world:world+1})
    expect(contact).toHaveBeenCalledTimes(3)
    authority.dispose()
    replica.dispose()
    music.close()
})

it("pede o atacante no impacto quando o som de contato não alimenta a música",()=>{
    const emit=vi.fn()
    const actor={name:"silvia"} as Creature,victim={name:"zombie",scene:{audioDirector:{emit}}} as unknown as Creature
    const hit={type:"dark",absorbed:0,healthDamage:5} as const
    const land=(specific:Cue)=>during(actor,{victim,specific},()=>confirm(actor,victim,hit as never,false,false,"skill","dark"))
    expect(land("chainsTaunt")).toBe(false)
    expect(land("snakeBite")).toBe(true)
    expect(emit.mock.calls.map(([cue])=>cue)).toEqual(["chainsTaunt","snakeBite"])
})

it("preserva o encontro e cursor nos dois quadros integrais de pausa, mas limpa após perda de vínculo",async()=>{
    const {ctx,context}=fixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const hero={team:{}} as Creature,enemy={team:{}} as Creature
    const report=vi.fn()
    const music=new AdventureMusic("dark-dungeon",hero,report)
    const tick=(at:number)=>music.tick(d,at,at,explore,()=>"")
    for(const at of [0,timing.confirm]){
        music.action(at,"arrowHit",enemy,hero)
        tick(at)
    }
    await settle()
    context.currentTime=2
    tick(timing.confirm+1)
    expect(d.sounding("flight")).toBe(true)
    const resetAudio=vi.fn(),reset=vi.spyOn(music,"reset")
    const net=Object.assign(Object.create(AdventureReplication.prototype),{
        ready:true,session:{suspended:false},game:{audioDirector:{adventureMusic:music}},sight:{geo:{doors:[]}},
        transitions:new Sequence(),frames:new Sequence(),applyWorld:vi.fn(),combat:{resetAudio,resetLayers:vi.fn(),noteAudioFrame:vi.fn()},
        special:{resetSummonAudio:vi.fn()},fire:{reset:vi.fn(),receive:vi.fn()},forest:{receive:vi.fn()},pause:()=>{music.pause();d.gamePause(true)},resume:()=>d.gamePause(false),
    })
    const snapshot=(seq:number,halt:boolean)=>net.apply({seq,halt,full:true,end:false,actors:[],shots:[],doors:[]},false)
    snapshot(1,true)
    expect(d.sounding("flight")).toBe(false)
    context.currentTime=42
    snapshot(2,false)
    tick(timing.confirm+2)
    await settle()
    expect(resetAudio.mock.calls).toEqual([[1,false,false],[2,false,false]])
    expect(reset).not.toHaveBeenCalled()
    expect(d.sounding("flight")).toBe(true)
    expect(d.cursor("flight")).toBe(2)
    expect(report.mock.calls.filter(([key])=>key==="eligible")).toHaveLength(1)
    net.ready=false
    snapshot(3,false)
    tick(timing.confirm+3)
    expect(reset).toHaveBeenCalledOnce()
    expect(d.snapshot.key).toBeUndefined()
    music.close()
})
it("só entrega ações atuais, confirmadas e visíveis ao seletor da réplica",()=>{
    const scene={events:new EventEmitter(),game:{events:new EventEmitter()},combatClock:{nowMs:12}} as unknown as Game
    const enemy={visible:true,team:{}} as Creature, hero={visible:true,team:{}} as Creature
    const audio=scene.audioDirector=new AudioDirector(scene)
    const music=audio.adventureMusic=new AdventureMusic("dark-dungeon",hero,vi.fn())
    const action=vi.spyOn(music,"action")
    const replica=new AdventureCombatEvents(scene,{host:false} as AdventureSession,[enemy,hero],new Map(),vi.fn())
    const event={action:"action",event:"arrowHit",index:0,victim:1,occurrence:2,seq:1,world:3,point:{x:1,y:2}}
    replica.revealAudio(3,new Set([enemy]))
    replica.receive(event)
    replica.revealAudio(3,new Set([enemy,hero]))
    replica.receive({...event,seq:2,victim:9})
    replica.receive({...event,seq:3,occurrence:-1})
    replica.receive({...event,seq:4,world:1})
    expect(action).not.toHaveBeenCalled()
    replica.receive({...event,seq:5})
    replica.receive({...event,seq:5})
    replica.resetAudio(4)
    replica.revealAudio(4,new Set([enemy,hero]))
    replica.receive({...event,seq:6})
    expect(action).toHaveBeenCalledExactlyOnceWith(12,"arrowHit",enemy,hero,2)
    replica.dispose()
})
