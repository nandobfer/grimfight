import { EventEmitter } from "node:events"
import { it, expect, vi, afterEach } from "vitest"
import { fixture,settle } from "../support/audioFixture"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { audioSettings,defaults } from "../../src/game/systems/Audio/AudioSettings"
import { budget } from "../../src/game/systems/Audio/AudioMixer"
import { follow,restoringFlows } from "../../src/game/systems/Audio/PoisonAbilityAudio"
import type { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
vi.mock("../../src/game/tools/EventBus",()=>({EventBus:new EventEmitter()}))

afterEach(()=>{
    AudioDirector.current?.dispose()
    audioSettings.update(defaults,false)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

it("rastro persiste após morte; enxame suspende; a última saída encerra a camada",async()=>{
    const {actor,director,events}=fixture()
    audioSettings.update({ambient:0},false)
    const voices=()=>Array.from(director.mixer!.voices,v=>v.key)
    const source={owner:actor,key:"trailGas" as const,id:1,point:{x:20,y:10}}
    const a=director.poison.add(source)
    const b=director.poison.add({...source,point:{x:80,y:10}})
    director.poison.add({...source,key:"swarm",id:2})
    events.emit("postupdate")
    await settle()
    expect(voices()).toEqual(["trailGas","swarm"])
    const voice=[...director.mixer!.voices][0]
    expect(voice.layer?.point?.x).toBe(50)
    a()
    actor.active=false
    events.emit("postupdate")
    expect(voices()).toEqual(["trailGas"])
    expect(voice.layer?.point?.x).toBe(80)
    events.emit("pause")
    expect(voices()).toEqual([])
    b()
    events.emit("resume")
    actor.active=true
    events.emit("postupdate")
    await settle()
    expect(voices()).toEqual(["swarm"])
    audioSettings.update({combat:0},false)
    events.emit("postupdate")
    expect(voices()).toEqual([])
    events.emit("gamestate","idle")
    audioSettings.update(defaults,false)
    events.emit("postupdate")
    await settle()
    expect(voices()).toEqual([])
})

it("mantém irmãos agrupados em voo longo e prioriza a vítima local posterior mesmo sob saturação",async()=>{
    const {director,actor,scene,events}=fixture()
    const enemy={x:10,y:20,active:true} as Creature
    const start=vi.spyOn(director.mixer!,"start")
    const end=director.poison.add({key:"snakeFlow",id:7,owner:enemy,point:enemy})
    const grouped=vi.fn()
    events.on("audio-metric",(key:string,n:number)=>{if(key==="poison_grouped") grouped(n)})
    director.play("snakeBite",enemy,enemy,false,{victim:enemy,occurrence:7})
    await settle()
    const voice=[...director.mixer!.voices][0]
    voice.stop()
    scene.combatClock.nowMs+=100000
    director.play("absorb",enemy,enemy,false,{victim:enemy,occurrence:7})
    await settle()
    expect(start).toHaveBeenCalledTimes(1)
    expect(grouped).toHaveBeenCalledExactlyOnceWith(1)
    grouped.mockClear()
    const flows=["trailGas","acidGas","swarm","novaFlow","snakeFlow"] as const
    for(let i=0;i<budget.combat;i++) director.play(flows[i%flows.length],actor,undefined,false,{loop:`gas:${i}`})
    await settle()
    expect(director.mixer!.voices.size).toBe(budget.combat)
    director.play("snakeBite",actor,enemy,false,{victim:actor,occurrence:7})
    await settle()
    expect(start.mock.calls.at(-1)?.[0]).toMatchObject({priority:1,key:"snakeBite"})
    expect(start.mock.calls.filter(([v])=>v.key==="snakeBite")).toHaveLength(2)
    expect(grouped).not.toHaveBeenCalled()
    director.play("snakeBite",enemy,enemy,false,{victim:enemy,occurrence:7})
    await settle()
    expect([...director.mixer!.voices].filter(v=>v.key==="snakeBite")).toHaveLength(1)
    expect(grouped).toHaveBeenCalledExactlyOnceWith(1)
    end()
    events.emit("shutdown")
    expect(director.mixer!.voices.size).toBe(0)
})

it("só contabiliza os contatos pendentes quando a voz representativa inicia",async()=>{
    const {director,actor,events}=fixture()
    const grouped=vi.fn()
    events.on("audio-metric",(key:string,n:number)=>{if(key==="poison_grouped") grouped(n)})
    for(const occurrence of [1,2]){
        for(let i=0;i<2;i++) director.play("snakeBite",actor,actor,false,{
            victim:actor,occurrence,valid:()=>occurrence===2,
        })
        expect(grouped).not.toHaveBeenCalled()
        await settle()
    }
    expect(grouped).toHaveBeenCalledExactlyOnceWith(1)
    expect(director.mixer!.voices.size).toBe(1)
})

it("não toca um efeito retirado enquanto o arquivo decodifica, recupera no próximo",async()=>{
    const {director,actor,events,context}=fixture()
    const source={owner:actor,point:actor,key:"novaFlow" as const,id:1}
    const end=director.poison.add(source)
    events.emit("postupdate")
    end()
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
    director.poison.add(source)
    context.state="suspended"
    context.dispatchEvent(new Event("statechange"))
    events.emit("postupdate")
    expect(director.mixer!.voices.size).toBe(0)
    context.state="running"
    context.dispatchEvent(new Event("statechange"))
    events.emit("postupdate")
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
})

it("hidrata só as camadas sobreviventes, suspende por foco e encerra sem Web Audio",async()=>{
    const {director,events,actor,scene}=fixture()
    const game=scene as unknown as Game
    actor.scene=game
    const hydrate=restoringFlows(game,()=>{
        follow(actor,"acidGas",{},actor)()
        follow(actor,"trailGas",{},actor)
    })
    events.emit("postupdate")
    expect(director.mixer!.voices.size).toBe(0)
    hydrate(director)
    events.emit("postupdate")
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["trailGas"])
    const focus=vi.spyOn(document,"hasFocus").mockReturnValue(false)
    window.dispatchEvent(new Event("blur"))
    events.emit("postupdate")
    expect(director.mixer!.voices.size).toBe(0)
    focus.mockReturnValue(true)
    window.dispatchEvent(new Event("focus"))
    events.emit("postupdate")
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
    director.dispose()
    const silent=new AudioDirector(Object.assign(game,{sound:undefined}))
    silent.poison.add({key:"trailGas",owner:actor,id:1,point:actor})
    expect(()=>events.emit("postupdate")).not.toThrow()
    expect(silent.mixer).toBeUndefined()
})

it("mede só a assinatura iniciada, recupera de falha e não repete variante após descarte",async()=>{
    const {director,events,actor,fetch}=fixture()
    await settle()
    const metrics:string[]=[]
    events.on("audio-metric",(k:string)=>metrics.push(k))
    const started=vi.spyOn(director.mixer!,"start")
    fetch.mockRejectedValueOnce(new Error("offline"))
    director.emit("overdrive",actor,actor,false,undefined,1)
    await settle()
    director.emit("overdrive",actor,actor,false,undefined,2)
    await settle()
    director.emit("overdrive",actor,actor,false,undefined,3,undefined,undefined,()=>false)
    director.emit("overdrive",actor,actor,false,undefined,4,undefined,undefined,()=>false)
    director.emit("overdrive",actor,actor,false,undefined,5)
    await settle()
    expect(metrics.filter(k=>k==="poison_eligible")).toHaveLength(5)
    expect(metrics.filter(k=>k==="poison_played")).toHaveLength(2)
    expect(metrics).not.toContain("poison_dropped")
    expect(new Set(started.mock.calls.map(([voice])=>voice.file)).size).toBe(2)
})
