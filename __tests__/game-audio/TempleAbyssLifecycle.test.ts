import {EventEmitter} from "node:events"
import {afterEach,it,expect,vi} from "vitest"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {AudioMixer,budget,type Voice} from "../../src/game/systems/Audio/AudioMixer"
import {audioSettings,defaults} from "../../src/game/systems/Audio/AudioSettings"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {TempleAbyssAudio} from "../../src/game/systems/Audio/TempleAbyssAudio"
import type {Game} from "../../src/game/scenes/Game"
import type {Creature} from "../../src/game/creature/Creature"

afterEach(()=>{AudioDirector.current?.life.dispose();vi.restoreAllMocks()})
function setup(){
    const events=new EventEmitter()
    const scene={events,state:"fighting",game:{events:new EventEmitter()},sound:{},appearance:{theme:"abyssal-void"},combatClock:{nowMs:0},
        cameras:{main:{midPoint:{x:0,y:0},worldView:{width:800}}}} as unknown as Game
    const unit=(name:string)=>({scene,name,active:true,visible:true,x:10,y:0}) as Creature
    const hero=unit("maximus"),actor=unit("seraph")
    const director=scene.audioDirector=new AudioDirector(scene,{hero,focus:()=>hero,sees:()=>true})
    const voices=new Set<Voice>()
    const start=vi.fn((v:Voice)=>{
        voices.add(v)
        v.move=vi.fn()
        v.stop=()=>{voices.delete(v);v.onRelease?.()}
        return true
    })
    const cache={ready:vi.fn(()=>({})),get:vi.fn(async()=>({}))}
    Object.assign(director,{mixer:{ctx:{state:"running"},voices,start,cache,stop:()=>{for(const v of voices)v.stop()}}})
    return {actor,hero,director,events,start,cache,voices,scene}
}
it("protege o herói e alterna pelo arquivo iniciado, inclusive após decodificação concorrente",async()=>{
    const {actor,hero,director,cache,start}=setup()
    cache.ready.mockReturnValue(undefined)
    director.play("wings-warning",actor,actor,false,{victim:hero})
    director.play("wings-warning",actor,actor,false,{victim:hero})
    cache.ready.mockReturnValue({})
    await Promise.resolve()
    expect(start.mock.calls.map(c=>c[0].priority)).toEqual([1,1])
    expect(new Set(start.mock.calls.map(c=>c[0].file)).size).toBe(2)
})
it("conta a entrada em silêncio e mede só a decodificação após habilitar Ambiente",async()=>{
    const {scene,director,cache,events}=setup()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    const now=vi.spyOn(performance,"now").mockReturnValue(0)
    const settings=vi.spyOn(audioSettings,"read").mockReturnValue({...defaults,ambient:0})
    const environment=new DungeonAudio(scene,director)
    cache.ready.mockReturnValue(undefined)
    environment.tick(false,{x:0,y:0})
    expect(metric).toHaveBeenCalledWith("abyss_entries",1)
    expect(cache.get).not.toHaveBeenCalled()
    settings.mockReturnValue(defaults)
    now.mockReturnValue(30000)
    Object.assign(scene.combatClock,{nowMs:30000})
    environment.tick(false,{x:0,y:0})
    expect(cache.get).toHaveBeenCalled()
    now.mockReturnValue(30042)
    await Promise.resolve()
    expect(metric).toHaveBeenCalledWith("abyss_load_ms",42)
    expect(metric.mock.calls.filter(([k])=>k==="abyss_entries")).toHaveLength(1)
    expect(metric.mock.calls.filter(([k])=>k==="abyss_loads")).toHaveLength(1)
})
it("falha de buffer, recuperação, pausa, debug e desligamento",async()=>{
    const {scene,director,cache,voices,events}=setup()
    const environment=new DungeonAudio(scene,director)
    cache.ready.mockReturnValue(undefined)
    cache.get.mockResolvedValueOnce(undefined)
    director.layer("cavern","temple-air",undefined,1)
    await Promise.resolve()
    expect(voices.size).toBe(0)
    cache.ready.mockReturnValue({})
    director.layer("cavern","temple-air",undefined,1)
    expect(voices.size).toBe(1)
    events.emit("pause")
    expect(voices.size).toBe(0)
    events.emit("resume")
    director.setAudition(true)
    director.layer("cavern","temple-air",undefined,1)
    expect(voices.size).toBe(0)
    director.setAudition(false)
    environment.tick(false,{x:0,y:0})
    expect([...voices].map(v=>v.key)).toEqual(["abyss-air","abyss-near"])
    events.emit("shutdown")
    expect(voices.size).toBe(0)
})
it("a troca de tema durante a decodificação invalida as duas camadas anteriores",async()=>{
    const {scene,director,cache,voices}=setup()
    const environment=new DungeonAudio(scene,director)
    cache.ready.mockReturnValue(undefined)
    environment.tick(false,{x:0,y:0})
    director.play("gravity-burst",{x:0,y:0})
    Object.assign(scene.appearance,{theme:"celestial-temple"})
    environment.tick(false,{x:0,y:0})
    await Promise.resolve()
    expect([...voices].map(v=>v.key)).toEqual(["temple-air","temple-near"])
    environment.close()
    expect(voices.size).toBe(0)
})
function combatMixer(director:AudioDirector){
    const param=()=>({value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()})
    const node={connect:vi.fn(),disconnect:vi.fn()}
    const ctx={state:"running",currentTime:0,createGain:()=>({...node,gain:param()}),
        createStereoPanner:()=>({...node,pan:param()}),createBufferSource:()=>({...node,start:vi.fn(),stop:vi.fn()}),
        createDynamicsCompressor:()=>({...node,threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()})}
    const mixer=director.mixer=new AudioMixer(ctx as unknown as AudioContext,node as unknown as AudioNode,vi.fn())
    mixer.apply(defaults)
    vi.spyOn(mixer.cache,"ready").mockReturnValue({} as AudioBuffer)
    return mixer
}
it.each([true,false])("sem quadro de aviso, canal cheio e acerto no herói local: %s",heroHit=>{
    const {director,actor,hero}=setup()
    Object.assign(actor,{name:"void_watcher",health:100})
    const mixer=combatMixer(director)
    for(let i=0;i<budget.combat;i++){
        const key=(["wings-build","solar-blade-build","void-waves-build","gravity-build"] as const)[i%4]
        director.play(key,actor,actor,false,{priority:1})
    }
    const before=[...mixer.voices]
    expect(before).toHaveLength(budget.combat)
    expect(before.every(v=>v.priority===1)).toBe(true)
    const replica=new TempleAbyssAudio()
    replica.confirm(actor,4,10,{x:10,y:0},heroHit?hero:undefined)
    replica.reveal()
    const burst=[...mixer.voices].find(v=>v.key==="void_watcher-burst")
    expect(burst?.priority).toBe(heroHit?1:undefined)
    expect(before.filter(v=>!mixer.voices.has(v))).toHaveLength(heroHit?1:0)
    replica.clear()
    mixer.dispose()
})
it("com o canal cheio preserva o aviso, o contato e a morte do herói",()=>{
    const {director,actor,hero}=setup()
    const mixer=combatMixer(director)
    const warning=director.play("light-judgment-warning",actor,actor,false,{victim:hero})
    for(let i=0;i<budget.combat;i++){
        const key=(["wings-build","solar-blade-build","void-waves-build","gravity-build"] as const)[i%4]
        director.play(key,actor,actor)
    }
    expect(mixer.voices.size).toBe(budget.combat)
    const contact=director.emit("steel",hero,actor,false,hero)
    const death=director.emit("death",hero,hero,false,hero)
    for(const voice of [warning,contact,death]){
        expect(voice?.priority).toBe(1)
        expect(mixer.voices.has(voice!)).toBe(true)
    }
    mixer.dispose()
})
it("o anfitrião sem Web Audio publica ator e vítima",()=>{
    const {actor,hero,director,events}=setup()
    const send=vi.fn()
    events.on("adventure-action",send)
    director.mixer=undefined
    director.emit("attack-seraph",actor,actor,false,hero)
    expect(send.mock.calls[0]).toEqual([actor,"attack-seraph",{x:10,y:0},false,hero])
})
