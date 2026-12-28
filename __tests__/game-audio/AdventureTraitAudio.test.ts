import {afterEach,expect,it,vi} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {AdventureCombatEvents} from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import {AdventureA10Events} from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import {AdventureEconomyReplication} from "../../src/game/systems/Adventure/Multiplayer/AdventureEconomyReplication"
import type {AdventureSession} from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"
import type {Game} from "../../src/game/scenes/Game"
const runtime=await vi.hoisted(async()=>{
    const {createPhaserRuntimeStub}=await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis,{Phaser:createPhaserRuntimeStub()}).Phaser
})
vi.mock("phaser",()=>new Proxy({default:runtime},{get:(o,k)=>k in o?Reflect.get(o,k):Reflect.get(runtime,k),has:()=>true}))
afterEach(()=>{AudioDirector.current?.dispose();vi.unstubAllGlobals()})
it("revisão local aceita altera formação; reposição integral e reenvio silenciosos",()=>{
    const {director:d,scene}=fixture(),play=vi.spyOn(d,"play")
    const playerTeam={activeTraits:[] as {name:string;activeStage:number}[]}
    Object.assign(scene,{playerTeam,audioDirector:d})
    const economy=Object.assign(Object.create(AdventureEconomyReplication.prototype),{
        game:scene,world:{objects:new Map()},authority:{},formation:{},local:{encounter:{playerId:"here"}},
        halt:vi.fn(),feedback:vi.fn(),publish:vi.fn(),counter:0,
    })
    const send=(revision:number,full=false)=>economy.apply({wallet:{playerId:"here",gold:0},formation:{total:0,members:[]},revision,full})
    send(1,true)
    playerTeam.activeTraits=[{name:"Druid",activeStage:1}]
    send(2)
    send(2)
    playerTeam.activeTraits=[]
    send(1)
    send(3,true)
    send(4)
    expect(play.mock.calls.map(([key])=>key)).toEqual(["synergyOn"])
})
it("revela uma única evasão com vítima local e recusa estado inválido ou vencido",async()=>{
    const {director:d,actor,scene}=fixture(),age=vi.fn(()=>1)
    Object.assign(actor,{name:"reno",visible:true})
    Object.assign(scene,{isAdventureReplica:true,audioDirector:d,playerTeam:{activeTraits:[{name:"Sniper",activeStage:1,comp:["reno"]}]}})
    const events=new AdventureCombatEvents(scene as unknown as Game,{host:false,hostAge:age} as unknown as AdventureSession,[actor],new Map(),vi.fn())
    const row={action:"action",event:"sniperEscape",index:0,victim:0,point:{x:5,y:3},world:2,sentAt:1,occurrence:41,seq:1}
    const start=vi.spyOn(d.mixer!,"start")
    events.receive(row)
    events.receive(row)
    expect(start).not.toHaveBeenCalled()
    events.revealAudio(2,new Set([actor]))
    await settle()
    expect(start.mock.calls[0][0]).toMatchObject({key:"sniperEscape",priority:1})
    events.receive({...row,seq:2})
    events.receive({...row,seq:3,victim:undefined,occurrence:42})
    events.receive({...row,seq:4,event:"deathSummon",occurrence:43,summon:"summon:2"})
    events.receive({...row,seq:5,point:{x:-1,y:0},occurrence:44})
    events.receive({...row,seq:6,occurrence:-2})
    age.mockReturnValue(999)
    events.receive({...row,seq:7,occurrence:45})
    events.resetAudio(2)
    events.receive({...row,seq:8,occurrence:46})
    await settle()
    expect(start).toHaveBeenCalledOnce()
})
it("marca do esqueleto exige remoção visível recente, mesma invocação e mestre",async()=>{
    const {director:d,actor,scene}=fixture()
    Object.assign(actor,{name:"zairon",visible:true})
    Object.assign(scene,{isAdventureReplica:true,audioDirector:d,playerTeam:{activeTraits:[{name:"Deatheater",activeStage:1,comp:["zairon"]}]}})
    const game=scene as unknown as Game
    const fx=new AdventureA10Events(game,[actor])
    const events=new AdventureCombatEvents(game,{host:false,hostAge:()=>1} as unknown as AdventureSession,
        [actor],new Map(),vi.fn(),()=>1,fx.summonAudible.bind(fx))
    const now=vi.spyOn(performance,"now").mockReturnValue(1000)
    try{
        for(const [id,visible,owner] of [[1,true,0],[2,false,0],[3,true,1],[4,true,0]] as const){
            fx.minions.set(`summon:${id}`,{unit:{owner},sprite:{active:true,visible,destroy:vi.fn()},bar:{destroy:vi.fn()}} as never)
        }
        fx.apply({minions:[],chains:[],beams:[]})
        const start=vi.spyOn(d.mixer!,"start")
        let seq=0
        const send=(id:number,victim=id,world=2)=>events.receive({action:"action",event:"deathMark",index:0,victim:0,
            summon:`summon:${id}`,victimSummon:`summon:${victim}`,point:{x:5,y:3},world,sentAt:performance.now()-1,occurrence:++seq,seq})
        events.revealAudio(2,new Set([actor]))
        send(2);send(3);send(1,4);send(9)
        await settle()
        expect(start).not.toHaveBeenCalled()
        send(1)
        await settle()
        expect(start.mock.calls.map(([v])=>v.key)).toEqual(["deathMark"])
        now.mockReturnValue(1300)
        events.revealAudio(3,new Set([actor]))
        send(4,4,3)
        await settle()
        expect(start).toHaveBeenCalledOnce()
    }finally{now.mockRestore()}
})
it("reconcilia a respiração, sem ataques de entrada históricos",async()=>{
    const {director:d,actor}=fixture()
    Object.assign(actor,{visible:true,health:5})
    const apply=(visible=true,member=true)=>d.traits.apply([{index:0,id:3}],[actor],new Set(visible?[actor]:[]),()=>member)
    apply()
    await settle()
    const voice=[...d.mixer!.voices][0]
    expect(voice.key).toBe("feralThreat")
    actor.x+=2
    apply()
    expect([...d.mixer!.voices]).toEqual([voice])
    apply(false)
    expect(d.mixer!.voices.size).toBe(0)
    apply()
    await settle()
    expect([...d.mixer!.voices].map(v=>v.key)).toEqual(["feralThreat"])
    apply(true,false)
    expect(d.mixer!.voices.size).toBe(0)
})
it("anfitrião sem mixer transmite ocorrência, posição e vítima, sem arquivo",()=>{
    const {director:d,actor,events}=fixture()
    const send=vi.fn()
    events.on("adventure-action",send)
    const mixer=d.mixer
    d.mixer=undefined
    d.traits.signal("sniperEscape",actor)
    d.mixer=mixer
    expect(send).toHaveBeenCalledWith(actor,"sniperEscape",{x:actor.x,y:actor.y},false,actor,expect.any(Number))
})
