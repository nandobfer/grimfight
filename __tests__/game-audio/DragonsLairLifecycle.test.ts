import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {AudioMixer,budget} from "../../src/game/systems/Audio/AudioMixer"
import {defaults} from "../../src/game/systems/Audio/AudioSettings"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import {fixture,settle} from "../support/audioFixture"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import type {Game} from "../../src/game/scenes/Game"
import type {Creature} from "../../src/game/creature/Creature"

afterEach(()=>{AudioDirector.current?.dispose();vi.restoreAllMocks();vi.unstubAllGlobals()})
function setup(){
    const events=new EventEmitter()
    const scene={events,state:"fighting",floor:1,appearance:{theme:"dragons-lair"},game:{events:new EventEmitter()},sound:{},
        combatClock:{nowMs:0,speed:1},cameras:{main:{midPoint:{x:0,y:0},worldView:{width:800}}}} as unknown as Game
    const unit=(name:string)=>Object.assign(new EventEmitter(),{scene,name,active:true,visible:true,x:10,y:0}) as unknown as Creature
    const victim=unit("maximus"),actor=unit("elder_dragon")
    const d=scene.audioDirector=new AudioDirector(scene,{hero:victim,focus:()=>victim,sees:()=>true})
    const param=()=>({value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()})
    const node={connect:vi.fn(),disconnect:vi.fn()}
    const ctx={state:"running",currentTime:0,createGain:()=>({...node,gain:param()}),
        createStereoPanner:()=>({...node,pan:param()}),createBufferSource:()=>({...node,start:vi.fn(),stop:vi.fn()}),
        createDynamicsCompressor:()=>({...node,threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()})}
    const mixer=d.mixer=new AudioMixer(ctx as unknown as AudioContext,node as unknown as AudioNode,vi.fn())
    mixer.apply(defaults)
    const ready=vi.spyOn(mixer.cache,"ready").mockReturnValue({} as AudioBuffer)
    const load=vi.spyOn(mixer.cache,"get").mockResolvedValue({} as AudioBuffer)
    return {actor,victim,d,scene,events,mixer,ready,load}
}
it("invocações e ataques simultâneos cedem vagas ao aviso e ao contato local",()=>{
    const {d,actor,victim,mixer}=setup()
    for(let i=0;i<budget.combat;i++){
        const key=(["elderRage","elderSnap","raiderAxe","drakeSnap","bomberThrow","raiderHit"] as const)[i%6]
        d.emit(key,{x:200*i,y:1},actor,false,actor)
    }
    expect(mixer.voices.size).toBe(budget.combat)
    const warning=d.play("elder-breath-warning",actor,actor,false,{priority:1})
    const contact=d.emit("hit-crush-flesh",victim,actor,false,victim)
    const death=d.emit("death",victim,victim,false,victim)
    d.emit("elderRage",actor,actor,false,actor)
    for(const voice of [warning,contact,death]){
        expect(voice?.priority).toBe(1)
        expect(mixer.voices.has(voice!)).toBe(true)
    }
})
it("troca no mesmo tema não ressuscita vozes antigas após decodificação",async()=>{
    const {d,scene,ready,actor,mixer}=setup()
    const ambient=new DungeonAudio(scene,d)
    ambient.tick(false,actor)
    d.play("elderRage",actor,actor)
    expect(mixer.voices.size).toBeGreaterThan(1)
    ready.mockReturnValue(undefined)
    d.play("elder-breath-build",actor,actor)
    scene.floor++
    ambient.tick(true,actor)
    await Promise.resolve()
    expect([...mixer.voices].map(v=>v.key)).toEqual(["vaultAir","vaultFight"])
    ambient.close()
    expect(mixer.voices.size).toBe(0)
})
it("falha, recuperação, pausa e retomada preservam a rotação efetivamente ouvida",async()=>{
    const {d,actor,events,mixer,ready,load}=setup()
    const first=d.play("elder-breath-warning",actor,actor)!
    ready.mockReturnValue(undefined)
    load.mockResolvedValueOnce(undefined)
    d.play("elder-breath-warning",actor,actor)
    await Promise.resolve()
    events.emit("pause")
    expect(mixer.voices.size).toBe(0)
    expect(d.play("elder-breath-warning",actor,actor)).toBeUndefined()
    events.emit("resume")
    ready.mockReturnValue({} as AudioBuffer)
    const next=d.play("elder-breath-warning",actor,actor)!
    expect(next.file).not.toBe(first.file)
    expect(mixer.voices.has(next)).toBe(true)
})
it("mede somente decodificações únicas e descarta a camada ao perder foco",async()=>{
    const {director,events,scene}=fixture()
    Object.assign(scene,{appearance:{theme:"dragons-lair"}})
    const metric=vi.fn()
    events.on("audio-metric",metric)
    const file=sounds.vaultAir.files[0]
    director.layer("vaultAir","vaultAir",undefined,1)
    await director.mixer!.cache.get(file)
    await settle()
    await director.mixer!.cache.get(file)
    expect(metric.mock.calls.filter(([key])=>key==="covil_loads")).toHaveLength(1)
    expect(director.mixer!.voices.size).toBe(1)
    const focus=vi.spyOn(document,"hasFocus").mockReturnValue(false)
    window.dispatchEvent(new Event("blur"))
    expect(director.mixer!.voices.size).toBe(0)
    focus.mockReturnValue(true)
    window.dispatchEvent(new Event("focus"))
    director.layer("vaultAir","vaultAir",undefined,1)
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
})
it("sem Web Audio a cena mantém o jogo silencioso",()=>{
    const scene={events:new EventEmitter(),game:{events:new EventEmitter()},sound:{},appearance:{theme:"dragons-lair"},
        combatClock:{nowMs:0}} as unknown as Game
    const d=new AudioDirector(scene)
    new DungeonAudio(scene,d).tick(false,{x:0,y:0})
    expect(d.mixer).toBeUndefined()
    expect(d.play("elder-breath-warning")).toBeUndefined()
})
