import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {beginFire} from "../../src/game/systems/Audio/FireAbilityAudio"
import {AudioMixer,budget,type Voice} from "../../src/game/systems/Audio/AudioMixer"
import {defaults} from "../../src/game/systems/Audio/AudioSettings"
import type {Game} from "../../src/game/scenes/Game"
import type {Creature} from "../../src/game/creature/Creature"

afterEach(()=>{AudioDirector.current?.life.dispose();vi.restoreAllMocks()})
function setup(){
    const events=new EventEmitter()
    const scene={events,state:"fighting",game:{events:new EventEmitter()},sound:{},
        cameras:{main:{midPoint:{x:0,y:0},worldView:{width:800}}}} as unknown as Game
    const unit=(name:string)=>({scene,name,active:true,visible:true,x:10,y:0}) as Creature
    const victim=unit("maximus"), actor=unit("yue")
    const d=scene.audioDirector=new AudioDirector(scene,{hero:victim,focus:()=>victim,sees:()=>true})
    const voices=new Set<Voice>()
    const start=vi.fn((v:Voice)=>{
        voices.add(v)
        v.move=vi.fn()
        v.stop=()=>{voices.delete(v);v.onRelease?.()}
        return true
    })
    const cache={ready:vi.fn(()=>({})),get:vi.fn(async()=>({}))}
    Object.assign(d,{mixer:{ctx:{state:"running"},voices,start,cache,stop:()=>{for(const v of voices)v.stop()}}})
    return {actor,victim,scene,unit,d,events,start,cache,voices}
}
it("duas canalizações independentes, prioridade local e término imediato",()=>{
    const {actor,victim,voices,events}=setup()
    const stop=beginFire(actor,"fireRayFlow",victim,200)
    beginFire(actor,"fireRayFlow",victim,200)
    expect([...voices].map(v=>v.priority)).toEqual([1,1])
    stop()
    stop()
    expect(voices.size).toBe(1)
    events.emit("gamestate","idle")
    expect(voices.size).toBe(0)
    events.emit("shutdown")
    expect(events.listenerCount("postupdate")).toBe(0)
})
it("cancelar antes da decodificação impede início tardio",async()=>{
    const {actor,victim,cache,start}=setup()
    cache.ready.mockReturnValue(undefined)
    const stop=beginFire(actor,"fireRayFlow",victim,200)
    stop()
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()
})
it("lava discreta acompanha a unidade até sua morte e retorna no renascimento",()=>{
    const {scene,events,unit,voices}=setup()
    const lava=unit("ragnaros")
    Object.assign(scene,{playerTeam:{getChildren:()=>[lava]}})
    events.emit("postupdate")
    const [v]=voices
    expect(v.priority).toBeGreaterThan(2)
    lava.x+=100
    events.emit("postupdate")
    expect(v.move).toHaveBeenCalled()
    lava.active=false
    events.emit("postupdate")
    expect(voices.size).toBe(0)
    lava.active=true
    events.emit("postupdate")
    expect(voices.size).toBe(1)
})
it("sem Web Audio ainda anuncia o evento ao cooperativo",()=>{
    const {d,events,actor,victim}=setup()
    const send=vi.fn()
    events.on("adventure-action",send)
    d.mixer=undefined
    d.emit("fireRayHit",victim,actor,false,victim)
    expect(send.mock.calls[0][4]).toBe(victim)
})
it("pausa e retomada não repetem a assinatura nem mantêm loop após o fim",()=>{
    const {events,actor,victim,voices,start}=setup()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    const stop=beginFire(actor,"fireRayFlow",victim,200)
    events.emit("pause")
    expect(voices.size).toBe(0)
    events.emit("resume")
    events.emit("postupdate")
    expect(start).toHaveBeenCalledTimes(2)
    stop()
    expect(voices.size).toBe(0)
    expect(metric.mock.calls.filter(([k])=>k.startsWith("skill_fire"))).toEqual([["skill_fire_played"],["skill_fire_channels"]])
})
it("canal cheio preserva o aviso real, o contato e a morte locais",()=>{
    const {d,victim,actor}=setup()
    const param=()=>({value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()})
    const node={connect:vi.fn(),disconnect:vi.fn()}
    const ctx={state:"running",currentTime:0,createGain:()=>({...node,gain:param()}),
        createStereoPanner:()=>({...node,pan:param()}),createBufferSource:()=>({...node,start:vi.fn(),stop:vi.fn()}),
        createDynamicsCompressor:()=>({...node,threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()})}
    const mixer=d.mixer=new AudioMixer(ctx as unknown as AudioContext,node as unknown as AudioNode,vi.fn())
    mixer.apply(defaults)
    vi.spyOn(mixer.cache,"ready").mockReturnValue({} as AudioBuffer)
    const warning=d.play("royal-strike-warning",actor,actor,false,{priority:1})
    for(let i=0;i<budget.combat;i++){
        const k=(["orbHit","flameSlashHit","lavaHit","empowerHit","fireHit"] as const)[i%5]
        d.emit(k,{x:i*200,y:0},actor,false,actor)
    }
    expect(mixer.voices.size).toBe(budget.combat)
    const contact=d.emit("fireRayHit",victim,actor,false,victim)
    const death=d.emit("death",victim,victim,false,victim)
    d.emit("fireHit",actor,actor,false,actor)
    for(const voice of [warning,contact,death]){
        expect(voice?.priority).toBe(1)
        expect(mixer.voices.has(voice!)).toBe(true)
    }
    mixer.dispose()
})
