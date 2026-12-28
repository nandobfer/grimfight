import { it,expect,vi,afterEach } from "vitest"
import { EventEmitter } from "node:events"
import { fixture,settle } from "../support/audioFixture"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
vi.mock("../../src/game/tools/EventBus",()=>({EventBus:new EventEmitter()}))
afterEach(()=>{AudioDirector.current?.dispose();vi.unstubAllGlobals()})
it("substitui a barreira durante decode e retoma só a válida após pausa",async()=>{
    const {director,actor,events}=fixture()
    const start=(id:number)=>director.emit("aegisHum",actor,actor,false,undefined,id)
    start(1); director.cancelCue(1);start(2);start(2)
    await settle()
    const active=()=>[...director.mixer!.voices].filter(v=>v.key==="aegisHum")
    expect(active()).toHaveLength(1)
    events.emit("pause")
    expect(active()).toHaveLength(0)
    events.emit("resume")
    await settle()
    expect(active()).toHaveLength(1)
    actor.emit("died")
    expect(active()).toHaveLength(1)
    director.cancelCue(2)
    expect(active()).toHaveLength(0)
})
it("remove só a corrente cancelada do grupo, sem ressuscitar após reset",async()=>{
    const {director,actor,scene}=fixture()
    for(const id of [1,2])director.emit("chainsOut",actor,actor,false,actor,id)
    director.cancelCue(1)
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
    director.cancelCue(2)
    expect(director.mixer!.voices.size).toBe(0)
    director.emit("aegisHum",actor,actor,false,undefined,3)
    scene.isAdventureReplica=true
    director.resetRemoteAudio()
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
})
it("descarta a fase interrompida no voo e libera sustentação e listeners no encerramento",async()=>{
    const {director,actor,events}=fixture()
    const count=actor.listenerCount("died")
    director.emit("chainsOut",actor,actor,false,actor,1)
    director.cancelCue(1)
    director.emit("aegisHum",actor,actor,false,undefined,2)
    await settle()
    const mixer=director.mixer!
    expect([...mixer.voices].map(v=>v.key)).toEqual(["aegisHum"])
    events.emit("gamestate","idle")
    events.emit("shutdown")
    expect(mixer.voices.size).toBe(0)
    expect(actor.listenerCount("died")).toBe(count)
    expect(events.listenerCount("update")).toBe(0)
})

it("falha de carregamento abandona a oração antiga e recupera na próxima",async()=>{
    const {director,actor,fetch}=fixture()
    await settle()
    fetch.mockRejectedValueOnce(new Error("offline"))
    director.emit("prayer",actor,actor,false,actor)
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
    director.emit("prayer",actor,actor,false,actor)
    await settle()
    expect(director.mixer!.voices.size).toBe(1)
})

it("contabiliza uma assinatura e uma execução agrupada após início efetivo",async()=>{
    const {director,actor,events}=fixture()
    const metrics:string[]=[]
    events.on("audio-metric",k=>metrics.push(k))
    director.emit("prayer",actor,actor,false,actor)
    director.emit("prayer",actor,actor,false,actor)
    await settle()
    expect(metrics.filter(k=>k.startsWith("ability_"))).toEqual(["ability_signed","ability_grouped"])
})
