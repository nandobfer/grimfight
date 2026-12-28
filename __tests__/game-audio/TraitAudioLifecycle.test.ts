import {it,expect,vi,afterEach} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {audioSettings} from "../../src/game/systems/Audio/AudioSettings"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
afterEach(()=>{AudioDirector.current?.dispose();vi.unstubAllGlobals();vi.restoreAllMocks()})
it("refresh conserva Feral; pausa, morte e remoção cancelam a voz correta",async()=>{
    const {actor,director:d,events}=fixture(),emit=vi.spyOn(d,"emit")
    Object.assign(actor,{visible:true,health:10})
    const t=d.traits,loops=()=>[...d.mixer!.voices].filter(v=>v.key==="feralThreat")
    t.enter(actor,true)
    await settle()
    const first=loops()[0]
    expect(first).toBeDefined()
    t.retire(actor)
    t.enter(actor,false)
    await settle()
    expect(loops()).toEqual([first])
    events.emit("pause")
    expect(loops()).toHaveLength(0)
    events.emit("resume")
    await settle()
    expect(loops()).toHaveLength(1)
    t.leave(actor,true)
    t.enter(actor,true)
    actor.active=false
    events.emit("postupdate")
    expect(loops()).toHaveLength(0)
    expect(emit.mock.calls.map(([k])=>k)).toEqual(["feralEnter","feralExit","feralEnter"])
})
it("decodificação concluída após retirada não ressuscita o loop",async()=>{
    const {actor,director:d}=fixture()
    d.traits.enter(actor,false)
    d.traits.retire(actor)
    await settle()
    expect([...d.mixer!.voices].filter(v=>v.key==="feralThreat")).toHaveLength(0)
})
it("não repete a última variante iniciada em requisições simultâneas",async()=>{
    const {director:d}=fixture()
    d.traits.baseline([])
    await settle()
    d.play("synergyOn")
    d.play("synergyOn")
    const files=[...d.mixer!.voices].filter(v=>v.key==="synergyOn").map(v=>v.file)
    expect(new Set(files).size).toBe(2)
})
it("falha de decode não consome a variação e a próxima ocorrência usa outra fonte",async()=>{
    const {director:d,actor,context}=fixture()
    await settle()
    const decode=context.decodeAudioData
    decode.mockRejectedValueOnce(new Error("decode"))
    d.traits.signal("holyMend",actor)
    await settle()
    expect([...d.mixer!.voices]).toHaveLength(0)
    d.traits.signal("holyMend",actor)
    await settle()
    expect([...d.mixer!.voices][0].file).toContain("holyMend-b")
})
it("orçamento cheio preserva morte local e a proteção do herói",async()=>{
    const {director:d,actor}=fixture()
    const fill=["clericSouls","deathMark","incendiaryIgnite","sorcererEcho"] as const
    for(const k of [...fill,"death","sniperEscape"] as const)await d.mixer!.cache.get(sounds[k].files[0])
    d.warmTraits([...fill])
    await settle()
    for(let i=0;i<budget.combat;i++)d.play(fill[i%fill.length],{x:i*200,y:0})
    expect(d.mixer!.voices.size).toBe(budget.combat)
    d.emit("death",actor,actor,false,actor)
    d.traits.signal("sniperEscape",actor)
    expect([...d.mixer!.voices].filter(v=>v.priority===1).map(v=>v.key)).toEqual(["death","sniperEscape"])
})
it("duas ameaças independentes, silêncio, retorno e fim da rodada",async()=>{
    const {director:d,actor,events}=fixture()
    const other=Object.assign(Object.create(actor),{x:50})
    d.warmTraits(["feralThreat"])
    await settle()
    d.traits.enter(actor,false)
    d.traits.enter(other,false)
    const loops=()=>[...d.mixer!.voices].filter(v=>v.key==="feralThreat")
    expect(loops()).toHaveLength(2)
    try{
        audioSettings.update({muted:true},false)
        expect(loops()).toHaveLength(0)
        d.traits.leave(actor,false)
    }finally{audioSettings.update({muted:false},false)}
    expect(loops()).toHaveLength(1)
    events.emit("gamestate","idle")
    expect(loops()).toHaveLength(0)
})
