import { afterEach, it, vi, expect } from "vitest"
import { EventEmitter } from "node:events"
import { fixture,settle } from "../support/audioFixture"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { audioSettings,defaults } from "../../src/game/systems/Audio/AudioSettings"
import { budget } from "../../src/game/systems/Audio/AudioMixer"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"
vi.mock("../../src/game/tools/EventBus",()=>({EventBus:new EventEmitter()}))

afterEach(()=>{
    AudioDirector.current?.dispose()
    audioSettings.update(defaults,false)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})
it("segue o projétil e respeita pausa, visibilidade, volume e fim da rodada",async()=>{
    const {actor,director,events,sources,scene}=fixture()
    actor.visible=true
    const point={x:30,y:10,visible:true,active:true}
    const metric=vi.spyOn(director,"physicalMetric")
    director.restore(()=>{
        director.emit("silverShot",actor,actor,false,actor)
        director.physical.follow("silverFlight",actor,point)
    })
    const tick=async()=>{events.emit("postupdate");await settle()}
    expect(sources).toHaveLength(0)
    await tick()
    expect(sources[0]).toMatchObject({loop:true,loopStart:.1,loopEnd:sounds.silverFlight.duration-.1})
    const move=vi.spyOn([...director.mixer!.voices][0],"move")
    scene.combatClock.speed=3
    point.x+=100
    await tick()
    expect(move).toHaveBeenCalledOnce()
    events.emit("pause")
    await tick()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    events.emit("resume")
    await tick()
    point.x=-1
    await tick()
    expect(sources[1].stop).toHaveBeenCalledOnce()
    point.x=30
    audioSettings.update({...defaults,combat:0},false)
    await tick()
    expect(sources).toHaveLength(2)
    audioSettings.update(defaults,false)
    await tick()
    expect(sources).toHaveLength(3)
    expect(metric.mock.calls.flat()).toEqual(["motion"])
    events.emit("gamestate","idle")
    expect(director.physical.tracks.size).toBe(0)
    expect(director.mixer!.voices.size).toBe(0)
})
it("cancela a preparação ainda em decodificação",async()=>{
    const {actor,director,sources}=fixture()
    actor.visible=true
    const cancel=director.physical.follow("kiGather",actor,actor)
    director.physical.tick()
    cancel()
    await settle()
    expect(sources).toHaveLength(0)
})
it("preserva dois orbes sob concorrência e admite o terceiro quando abre vaga",async()=>{
    const {director,actor,sources}=fixture()
    actor.visible=true
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    const stops=[10,20,30].map(x=>director.physical.follow("kiFlight",actor,{x,y:10,active:true,visible:true}))
    director.physical.tick()
    await settle()
    const chosen=[...director.mixer!.voices]
    expect(chosen).toHaveLength(2)
    for(const at of [400,800,1200]){
        clock.mockReturnValue(at)
        director.physical.tick()
        await settle()
        expect([...director.mixer!.voices]).toEqual(chosen)
        expect(sources).toHaveLength(2)
    }
    const first=chosen[0].layer!.point!.x
    stops[[10,20,30].indexOf(first)]()
    director.physical.tick()
    await settle()
    expect(director.mixer!.voices.size).toBe(2)
    expect(director.mixer!.voices.has(chosen[1])).toBe(true)
    expect(sources).toHaveLength(3)
})
it("descarta contato confirmado sem contar órfão ao encerrar a rodada",async()=>{
    const {director,actor,events,sources}=fixture()
    const metric=vi.spyOn(director,"physicalMetric")
    director.play("cleaveCut",actor,actor,false,{victim:actor,occurrence:1})
    events.emit("gamestate","idle")
    await settle()
    expect(metric).not.toHaveBeenCalledWith("orphan")
    expect(sources).toHaveLength(0)
})
it("conta a assinatura agrupada e a falha sem repetir a última variante",async()=>{
    const {director,actor,fetch}=fixture()
    const metric=vi.spyOn(director,"physicalMetric")
    await settle()
    fetch.mockRejectedValueOnce(Error())
    director.emit("shadowOut",actor,actor)
    await settle()
    const a=director.play("shadowOut",actor)
    director.play("shadowOut",actor)
    await settle()
    const b=director.play("shadowOut",{x:300,y:10})
    await settle()
    expect(a?.file).not.toBe(b?.file)
    expect(metric.mock.calls.map(([k])=>k)).toEqual(["dropped","played","grouped","played"])
})
it("mantém a vítima local em prioridade 1 sob saturação",async()=>{
    const {director,actor}=fixture()
    const mixer=director.mixer!
    for(let i=0;i<budget.combat;i++){
        director.play((["shadowCut","kiHit","silverHit","rukiaCut"] as const)[i%4],{x:100*i,y:0})
        await settle()
    }
    expect(mixer.voices.size).toBe(budget.combat)
    const voice=director.play("cleaveCut",actor,undefined,false,{victim:actor})
    await settle()
    expect(voice?.priority).toBe(1)
    expect([...mixer.voices]).toContain(voice)
})
