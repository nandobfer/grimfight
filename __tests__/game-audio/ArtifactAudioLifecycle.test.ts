import {EventEmitter} from "node:events"
import {afterEach,it,expect,vi} from "vitest"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {audioSettings,defaults} from "../../src/game/systems/Audio/AudioSettings"
import {AudioMixer,budget,type Voice} from "../../src/game/systems/Audio/AudioMixer"
import {activate,gearArea} from "../../src/game/systems/Audio/ArtifactAudio"

afterEach(()=>{AudioDirector.current?.life.dispose();vi.restoreAllMocks()})
it("não recupera ativações de pausa, silêncio ou perda de foco; velocidade não muda o timbre",()=>{
    const {actor,scene,d,events,start}=setup()
    const prefs={...defaults}
    vi.spyOn(audioSettings,"read").mockReturnValue(prefs)
    events.emit("pause")
    activate(actor,"manazane")
    events.emit("resume")
    prefs.combat=0
    activate(actor,"manazane")
    prefs.combat=30
    d.blurred=true
    activate(actor,"manazane")
    d.blurred=false
    scene.gameSpeed=5
    activate(actor,"manazane")
    expect(start).toHaveBeenCalledOnce()
    expect(start.mock.calls[0][4]).toBe(0)
})
function setup(){
    const events=new EventEmitter()
    const scene={events,state:"fighting",roundFlow:{isEnding:true},game:{events:new EventEmitter()},sound:{},
        cameras:{main:{midPoint:{x:0,y:0},worldView:{width:800}}}}
    const actor={scene,active:true,x:10,y:0,team:{}},victim={...actor,x:40}
    const d=scene.audioDirector=new AudioDirector(scene)
    const voices=new Set<Voice>()
    const start=vi.fn((v:Voice)=>{
        voices.add(v)
        v.stop=()=>{voices.delete(v);v.onRelease?.()}
        return true
    })
    const cache={ready:vi.fn(()=>({})),get:vi.fn(async()=>({}))}
    Object.assign(d,{mixer:{ctx:{state:"running"},voices,start,cache,stop:AudioMixer.prototype.stop,warnings:new Set()}})
    const idle=()=>{scene.state="idle";events.emit("gamestate","idle")}
    return {actor,victim,scene,d,events,start,cache,voices,idle}
}

it("canal saturado prioriza vítima local e preserva aviso e morte",()=>{
    const {scene,d,actor,victim}=setup()
    scene.playerTeam=victim.team
    actor.team={}
    const param=()=>({value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()})
    const node={connect:vi.fn(),disconnect:vi.fn()}
    const ctx={state:"running",currentTime:0,createGain:()=>({...node,gain:param()}),
        createStereoPanner:()=>({...node,pan:param()}),createBufferSource:()=>({...node,start:vi.fn(),stop:vi.fn()}),
        createDynamicsCompressor:()=>({...node,threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()})}
    const mixer=d.mixer=new AudioMixer(ctx,node,vi.fn())
    mixer.apply(defaults)
    vi.spyOn(mixer.cache,"ready").mockReturnValue({})
    const metrics=vi.fn()
    scene.events.on("audio-metric",metrics)
    const detail=d.play("dragonclaw",actor,actor,false,{priority:5})
    const warning=d.play("royal-strike-warning",actor,actor,false,{priority:1})
    for(let i=0;i<budget.combat;i++){
        const k=["orbHit","flameSlashHit","lavaHit","empowerHit","fireHit"][i%5]
        d.emit(k,{x:i*200,y:0},actor,false,actor)
    }
    expect(mixer.voices.size).toBe(budget.combat)
    expect(mixer.voices.has(detail)).toBe(false)
    expect(metrics.mock.calls.filter(([k])=>k.startsWith("artifact_"))).toEqual([
        ["artifact_played",1],["artifact_evicted",1],
    ])
    const contact=d.emit("nashor",victim,actor,false,victim,10)
    const death=d.emit("death",victim,victim,false,victim)
    d.emit("nashor",actor,actor,false,actor,11)
    for(const voice of [warning,contact,death]){
        expect(voice?.priority).toBe(1)
        expect(mixer.voices.has(voice)).toBe(true)
    }
    mixer.dispose()
})

it("falha de decodificação não avança a variante e não reproduz a ocorrência antiga",async()=>{
    const {actor,cache,start}=setup()
    cache.ready.mockReturnValue(undefined)
    cache.get.mockResolvedValueOnce(undefined)
    activate(actor,"manazane")
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()
    activate(actor,"manazane")
    await Promise.resolve()
    expect(start).toHaveBeenCalledOnce()
    expect(start.mock.calls[0][0].file).toBe(cache.get.mock.calls[0][0])
})

it("investida cancelada antes do decode não invalida a chegada confirmada",async()=>{
    const {actor,victim,cache,d,start}=setup()
    cache.ready.mockReturnValue(undefined)
    d.emit("prowlersclaw",actor,actor,false,victim,83)
    d.cancelCue(83)
    d.emit("clawArrival",victim,actor,false,victim,83)
    await Promise.resolve()
    expect(start.mock.calls.map(([v])=>v.key)).toEqual(["clawArrival"])
})

it.each(["titanichydra","ludenstempest"])("só o impacto letal %s atravessa idle",key=>{
    const {actor,victim,events,voices,idle}=setup()
    activate(actor,"manazane")
    gearArea(actor,key,victim,victim,idle)
    expect([...voices].map(v=>v.key)).toEqual([key])
    events.emit("gamestate","fighting")
    expect(voices.size).toBe(0)
})

it.each(["pause","shutdown","late","idle"])("descarta decodificação após %s",async reason=>{
    const {actor,victim,events,cache,start,idle}=setup()
    cache.ready.mockReturnValue(undefined)
    gearArea(actor,"titanichydra",victim,victim,reason==="idle"?()=>{}:idle)
    if(reason==="late")vi.spyOn(performance,"now").mockReturnValue(performance.now()+budget.late+1)
    else if(reason==="idle")idle()
    else events.emit(reason)
    await Promise.resolve()
    expect(start).not.toHaveBeenCalled()
})

it("agrupa cópias, bloqueia repetição, alterna após sucesso e cancela investida",()=>{
    const {actor,victim,d,start,voices,events}=setup()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    const event={}
    activate(actor,"titanresolve",undefined,actor,event)
    activate(actor,"titanresolve",undefined,actor,event)
    activate(actor,"titanresolve")
    expect(metric).toHaveBeenCalledWith("artifact_suppressed",1)
    expect(metric).toHaveBeenCalledWith("artifact_grouped",1)
    vi.spyOn(performance,"now").mockReturnValue(performance.now()+1000)
    activate(actor,"titanresolve")
    expect(start.mock.calls[0][0].file).not.toBe(start.mock.calls[1][0].file)
    d.emit("prowlersclaw",actor,actor,false,victim,98)
    d.cancelCue(98)
    expect([...voices].map(v=>v.key)).toEqual(["titanresolve","titanresolve"])
})
