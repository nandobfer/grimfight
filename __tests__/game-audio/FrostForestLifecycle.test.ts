import {afterEach,it,expect,vi} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {sustain} from "../../src/game/systems/Audio/FrostForestAudio"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {strikes13,type Strike13} from "../../src/game/systems/Audio/FrostForestAudioCatalog"
afterEach(()=>vi.unstubAllGlobals())
it("troca de tema invalida aviso pendente e uma fase confirmada não repete",async()=>{
    const {actor,director,events}=fixture()
    Object.assign(actor,{visible:true,health:5})
    director.play("glacial-hammer-warning",actor,actor)
    director.leaveForestTheme()
    director.play("crush-warning",actor,actor)
    director.play("land-forest_wolf",actor,actor,false,{occurrence:7})
    director.play("land-forest_wolf",actor,actor,false,{occurrence:7})
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key).sort()).toEqual(["crush-warning","land-forest_wolf"])
    events.emit("shutdown")
})
it("recupera a sustentação depois de falha de decodificação",async()=>{
    const {actor,director,events,context}=fixture()
    Object.assign(actor,{visible:true,health:5})
    await settle() // finish the director's initial warm-up first
    context.decodeAudioData.mockRejectedValueOnce(new Error("decode"))
    sustain(director,actor,"root",9,()=>true)
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
    sustain(director,actor,"root",9,()=>true)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["root-hold"])
    events.emit("shutdown")
})
it("prioriza perigo local sob saturação e descarta a camada pendente",async()=>{
    const {actor,director,events}=fixture()
    Object.assign(actor,{visible:true,health:5})
    const enemy=Object.assign(Object.create(actor),{name:"forest_wolf"})
    sustain(director,actor,"root",4,()=>true)
    director.stopPersistent("bind:4")
    for(const id of Object.keys(strikes13) as Strike13[]){
        director.play(`${id}-tail`,actor,enemy)
        director.play(`${id}-burst`,actor,enemy)
    }
    await settle()
    expect(director.mixer!.voices.size).toBe(budget.combat)
    director.play("bite-forest_wolf",actor,enemy,false,{victim:actor})
    await settle()
    const voices=[...director.mixer!.voices]
    expect(voices.some(v=>v.key==="root-hold")).toBe(false)
    expect(voices.find(v=>v.key==="bite-forest_wolf")?.priority).toBe(1)
    events.emit("shutdown")
    expect(director.mixer?.voices.size??0).toBe(0)
})
it("silencia a sustentação na pausa e descarta o carregamento antigo",async()=>{
    const {actor,director,events}=fixture()
    Object.assign(actor,{visible:true,health:5})
    sustain(director,actor,"web",9,()=>true)
    events.emit("pause")
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
    events.emit("resume")
    sustain(director,actor,"web",9,()=>true)
    await settle()
    expect([...director.mixer!.voices].filter(v=>v.key==="web-hold")).toHaveLength(1)
    events.emit("shutdown")
})
