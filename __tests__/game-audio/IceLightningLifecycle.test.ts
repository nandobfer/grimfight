import { afterEach,expect,it,vi } from "vitest"
import { EventEmitter } from "node:events"
import { iceArena } from "./iceArena"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { Blizzard } from "../../src/game/fx/Blizzard"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { Jacrost } from "../../src/game/creature/classes/Jacrost"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"
import { CombatClock } from "../../src/game/systems/CombatClock"
import type { Creature } from "../../src/game/creature/Creature"
import { ChainLightning } from "../../src/game/systems/ChainLightning/ChainLightning"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import type { AdventureSession } from "../../src/game/systems/Adventure/Multiplayer/AdventureSession"

const settle=()=>new Promise<void>(resolve=>setImmediate(resolve))
afterEach(()=>{
    EventBus.emit("gamestate","idle")
    AudioDirector.current?.dispose()
    vi.unstubAllGlobals()
})

function listen({scene}:ReturnType<typeof iceArena>,hero?:Creature, delayed:string[]=[]){
    vi.stubGlobal("window",new EventTarget())
    vi.stubGlobal("document",Object.assign(new EventTarget(),{hasFocus:()=>true}))
    vi.stubGlobal("fetch",async(url:string)=>({ok:true,arrayBuffer:async()=>url}))
    const node=()=>({connect:vi.fn(),disconnect:vi.fn()})
    const param=()=>({value:0,setTargetAtTime:vi.fn(),cancelScheduledValues:vi.fn()})
    let release!:()=>void
    const gate=new Promise<void>(resolve=>{release=resolve})
    const context=Object.assign(new EventTarget(),{
        state:"running",currentTime:0,
        decodeAudioData:async(url:string)=>{
            if(delayed.some(file=>url.includes(file))) await gate
            return {length:100,numberOfChannels:2}
        },
        createDynamicsCompressor:()=>({...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}),
        createGain:()=>({...node(),gain:param()}),
        createStereoPanner:()=>({...node(),pan:param()}),
        createBufferSource:()=>({...node(),start:vi.fn(),stop:vi.fn()}),
    })
    Object.assign(scene,{game:{events:new EventEmitter()},sound:{context,destination:node()},combatClock:new CombatClock(),
        cameras:{main:{midPoint:{x:0,y:0},worldView:{width:800}}}})
    const director=new AudioDirector(scene,hero?{hero,focus:()=>({x:0,y:0}),sees:()=>true}:undefined)
    scene.audioDirector=director
    const mixer=director.mixer!
    const start=vi.spyOn(mixer,"start")
    return {director,mixer,start,release}
}

it("posiciona os dois saltos próximos na Torre e bloqueia só a retransmissão",async()=>{
    const a=iceArena(),caster=a.hero("statikk")
    a.enemy.active=false
    for(const x of [60,80,100]) a.addEnemy(MonsterRegistry.create("zombie",a.scene),x,20)
    const {director,start,mixer}=listen(a)
    const emit=vi.spyOn(director,"emit")
    ChainLightning.strike(caster,a.enemy,{limit:4,ratio:.5,source:"chain",damage:1})
    director.emit(...emit.mock.calls.find(c=>c[6]===2)!)
    await settle()
    expect(start.mock.calls.map(([v,,pan])=>[v.key,pan])).toEqual([
        ["lightning",60/400],["sparkJump",80/400],["sparkJump",100/400]])
    expect(mixer.voices.size).toBe(3)
})

it.each([1,2,3])("onda a 5× com decodificações pendentes: %i",async count=>{
    const a=iceArena(),u=a.hero("ymir") as Ymir
    a.enemy.active=false
    const files=sounds.novaWave.files
    const {mixer,start,release}=listen(a,undefined,count===3?files:files.slice(1,1+count))
    await settle()
    expect(files.map(f=>mixer.cache.status(f))).toEqual(count===3?["carregando","carregando","carregando"]:
        ["pronto","carregando",count===1?"pronto":"carregando"])
    const clock=a.scene.combatClock
    clock.setSpeed(5)
    for(let i=0;i<2;i++){
        const tween=counter(a)
        u.castAbility()
        u.emit("frozen")
        const wave=tween()
        const origin=clock.nowMs
        const half=wave.duration/clock.speed/2
        const advance=()=>{
            clock.advance(half)
            const progress=(clock.nowMs-origin)/wave.duration
            wave.onUpdate({progress,getValue:()=>wave.to*(1-(1-progress)**3)})
            if(progress>=1) wave.onComplete()
            a.scene.events.emit("postupdate")
        }
        advance()
        expect(u.casting).toBe(false)
        const active=()=>[...mixer.voices].filter(v=>v.key==="novaWave")
        expect(active().map(v=>v.file)).toEqual(count===3?[]:[files[i===1 && count===1?2:0]])
        advance()
        expect(active()).toHaveLength(0)
    }
    release()
    await settle()
    expect(start.mock.calls.filter(([v])=>v.key==="novaWave")).toHaveLength(count===3?0:2)
})

it("a réplica destaca uma única vez o escudo do convidado ao lado do companheiro",async()=>{
    const a=iceArena(),host=a.hero("jacrost"),other=a.hero("reno"),local=a.hero("ymir")
    host.x=30
    other.x=180
    local.x=200
    Object.defineProperty(a.scene,"isAdventureReplica",{value:true})
    const {start,mixer}=listen(a,local)
    const actors=[host,other,local]
    const replica=new AdventureCombatEvents(a.scene,{host:false,hostAge:()=>0,clockUncertaintyMs:0} as AdventureSession,actors,new Map(),vi.fn())
    replica.revealAudio(42,new Set(actors))
    const shield=(victim:number)=>({
        action:"action",event:"frostShield",sentAt:performance.now(),index:0,world:42,seq:victim,victim,
        point:{x:actors[victim].x,y:actors[victim].y},
    })
    replica.receive(shield(1))
    replica.receive(shield(2))
    replica.receive(shield(2))
    await settle()
    const localStarts=start.mock.calls.filter(([voice])=>voice.key==="frostShield" && voice.priority===1)
    expect(localStarts).toHaveLength(1)
    const [voice,,pan]=localStarts[0]
    expect(pan).toBe(local.x/400)
    expect(mixer.voices.has(voice)).toBe(true)
    replica.dispose()
})

it("Jacrost remoto protege o grupo e o mixer destaca a posição do jogador local",async()=>{
    const a=iceArena(),u=a.hero("jacrost") as Jacrost,other=a.hero("reno"),local=a.hero("ymir")
    u.x=30
    other.x=100
    local.x=200
    a.enemy.active=false
    const {start,mixer}=listen(a,local)
    const shields=()=>[u,other,local].map(unit=>unit.shield)
    const before=shields()
    const cancelled=counter(a)
    u.castAbility()
    u.emit("frozen")
    cancelled().onUpdate({getValue:()=>1})
    expect(shields()).toEqual(before)
    const impact=counter(a)
    u.castAbility()
    impact().onUpdate({getValue:()=>1})
    const after=shields()
    after.forEach((value,i)=>expect(value).toBeGreaterThan(before[i]))
    u.emit("frozen")
    const resumed=counter(a)
    u.resumeStorm({elapsed:1,impacted:true})
    resumed().onUpdate({getValue:()=>1})
    resumed().onComplete()
    await settle()
    expect(shields()).toEqual(after)
    expect(start.mock.calls.filter(([v])=>v.key==="frostShield").map(([v,,pan])=>[v.priority,pan]))
        .toEqual([[2,u.x/400],[1,local.x/400]])
    expect([...mixer.voices].filter(v=>v.key==="frostShield")).toHaveLength(2)
})

it("mantém uma prisão por alvo até a expiração final e limpa sem ruptura na morte",()=>{
    const a=iceArena(),u=a.hero("jadis")
    const layers=[100,200].map(ms=>new Freeze(a.enemy,u,ms))
    layers.forEach(l=>l.start())
    layers[1].expire()
    expect(a.startPersistent).toHaveBeenCalledOnce()
    expect(a.stopPersistent).not.toHaveBeenCalled()
    layers[0].update(layers[0].duration)
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    const saved=new Freeze(a.enemy,u,100,undefined,true)
    saved.start()
    a.enemy.health=0
    saved.expire()
    expect(a.cues()).toEqual(["freeze","shatter"])
    expect(a.stopPersistent).toHaveBeenCalledTimes(2)
})
it("as tempestades sobrevivem à conjuradora e terminam independentemente",()=>{
    const a=iceArena(),u=a.hero("jadis")
    const one=new Blizzard(u,a.enemy,1,1),two=new Blizzard(u,a.enemy,1,1)
    u.active=false
    a.ice.sync()
    expect(a.stopPersistent).not.toHaveBeenCalled()
    const [first,second]=a.startPersistent.mock.calls
    expect(first[0]).not.toBe(second[0])
    two.destroy()
    expect(a.stopPersistent.mock.calls).toEqual([[second[0]]])
    one.destroy()
    expect(a.stopPersistent.mock.calls[1][0]).toBe(first[0])
    expect(a.cues()).toEqual([])
})
function counter(a:ReturnType<typeof iceArena>){
    const add=vi.fn(()=>({stop:vi.fn(),remove:vi.fn()}))
    Object.assign(a.scene.tweens,{addCounter:add})
    return ()=>Reflect.get(add.mock.calls,0)[0]
}
it("a onda fica no ponto de liberação após interromper a pose e retoma no progresso salvo",()=>{
    const a=iceArena(),u=a.hero("ymir") as Ymir
    const tween=counter(a)
    u.castAbility()
    u.emit("frozen")
    expect(u.casting).toBe(false)
    expect(a.stopPersistent).not.toHaveBeenCalled()
    tween().onComplete()
    expect(a.stopPersistent).toHaveBeenCalledOnce()
    u.releaseNova({x:9,y:8,progress:.6,hit:new Set()})
    expect(a.ice.capture([u])[0]).toMatchObject({key:"novaWave",x:9,y:8,progress:.6})
    expect(a.cues()).toEqual(["novaStart"])
    a.scene.events.emit("gamestate","idle")
    expect(a.stopPersistent).toHaveBeenCalledTimes(2)
})
it.each([false,true])("Jacrost respeita o impacto consumido: %s",impacted=>{
    const a=iceArena(),u=a.hero("jacrost") as Jacrost
    const tween=counter(a)
    u.resumeStorm({elapsed:1,impacted})
    tween().onUpdate({getValue:()=>1})
    tween().onUpdate({getValue:()=>1})
    expect(a.cues().filter(k=>k==="frostShield")).toHaveLength(impacted?0:1)
    u.emit("frozen")
    expect(a.stopPersistent).toHaveBeenCalledWith(a.startPersistent.mock.calls[0][0])
})
