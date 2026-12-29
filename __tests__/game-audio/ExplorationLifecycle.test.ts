import {expect,it,vi} from "vitest"
import {ExplorationAudio} from "../../src/game/systems/Audio/ExplorationAudio"
import {fixture,settle} from "../support/audioFixture"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"

it.each([true,false])("duas quedas próximas compartilham o desfecho da decodificação: sucesso=%s",async success=>{
    const {director,context,events,sources}=fixture()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    try{
        await settle()
        context.decodeAudioData.mockClear()
        if(!success)context.decodeAudioData.mockRejectedValueOnce(Error("decode"))
        for(const id of ["a","b"])director.exploration.fall(id,"fallGold",{x:2,y:1},{})()
        expect(director.grouped).toBe(1)
        await settle()
        expect(context.decodeAudioData).toHaveBeenCalled()
        expect(sources).toHaveLength(success?1:0)
        const results=metric.mock.calls.map(([key])=>key).filter(key=>key.startsWith("explore_"))
        expect(results).toEqual(success?["explore_played","explore_grouped"]:["explore_dropped","explore_dropped"])
    }finally{director.dispose();vi.unstubAllGlobals()}
})

it("a coleta espera a queda representante de duas pilhas agrupadas",async()=>{
    const {director,scene}=fixture()
    const audio=director.exploration,point={x:2,y:1}
    try{
        await settle()
        const play=vi.spyOn(director,"play")
        audio.fall("a","fallGold",point,{})()
        audio.fall("b","fallGold",point,{})()
        audio.collect("b","gold",point,2)
        scene.combatClock.nowMs=80
        audio.tick(80)
        expect(play.mock.calls.map(([key])=>key)).toEqual(["fallGold","fallGold"])
        await settle()
        audio.tick(150)
        await settle()
        expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["fallGold","gold"])
    }finally{director.dispose();vi.unstubAllGlobals()}
})

it("após erro de decodificação só o próximo evento toca; descarte cancela a próxima queda",async()=>{
    const {director,context,sources}=fixture()
    try{
        await settle() // conclui a pré-carga do diretor antes de simular a falha da coleta
        context.decodeAudioData.mockRejectedValueOnce(Error("decode"))
        director.exploration.play("takeRelic",{x:1,y:1})
        await settle()
        expect(sources).toHaveLength(0)
        director.exploration.play("takeRelic",{x:250,y:1})
        await settle()
        expect(sources).toHaveLength(1)
        director.exploration.play("fallRare",{x:2,y:2},{delay:50})
        director.dispose()
        director.exploration.tick(100)
        await settle()
        expect(sources).toHaveLength(1)
    }finally{director.dispose();vi.unstubAllGlobals()}
})

it("alterna A/B/C após início e protege alertas sob saturação do canal de combate",async()=>{
    const {director}=fixture()
    const mixer=director.mixer!
    try{
        const files=[]
        for(let i=0;i<3;i++){
            director.exploration.play("takeCommon",{x:200*i,y:0})
            await settle()
            files.push([...mixer.voices].at(-1)?.file)
        }
        expect(files).toEqual(sounds.takeCommon.files)
        mixer.stop()
        const stop=vi.fn()
        for(let i=0;i<budget.combat;i++)mixer.voices.add({channel:"combat",key:"steel",priority:1,stop} as never)
        director.exploration.play("fallRare",{x:0,y:0},{priority:2})
        await settle()
        expect(stop).not.toHaveBeenCalled()
        mixer.voices.clear()
    }finally{director.dispose();vi.unstubAllGlobals()}
})

it("no mixer descarta a origem oculta durante decode, agrupa e limpa a pausa",async()=>{
    const {director,events,sources,scene}=fixture()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    try{
        const p={x:12,y:2}
        director.exploration.play("takeRare",p)
        p.x=-1
        await settle()
        expect(sources).toHaveLength(0)
        p.x=8
        director.exploration.play("takeRare",p)
        director.exploration.play("takeRare",p)
        await settle()
        expect(sources).toHaveLength(1)
        expect(sources[0].start).toHaveBeenCalledOnce()
        expect(metric).toHaveBeenCalledWith("explore_grouped",1)
        expect(metric).toHaveBeenCalledWith("explore_played",expect.any(Number))
        scene.combatClock.speed=3
        director.exploration.play("fallGold",p,{delay:50})
        events.emit("pause")
        events.emit("resume")
        director.exploration.tick(70)
        await settle()
        expect(sources).toHaveLength(1)
        expect(metric.mock.calls.filter(([k])=>k==="explore_dropped")).toHaveLength(2)
    }finally{director.dispose();vi.unstubAllGlobals()}
})

it("descida é medida no início, rejeição é terminal e uma nova tentativa pode tocar",()=>{
    const metric=vi.fn(),play=vi.fn()
    const audio=new ExplorationAudio({play} as never,()=>0,metric)
    audio.play("descend")
    expect(metric).not.toHaveBeenCalled()
    const first=play.mock.calls[0][4]
    first.rejected()
    first.started()
    audio.play("descend")
    play.mock.calls[1][4].started()
    audio.clear()
    expect(metric.mock.calls.map(([k])=>k)).toEqual(["explore_dropped","explore_played"])
})
it("o relógio da simulação ordena as quedas e a troca de geração cancela as pendências",()=>{
    const metric=vi.fn(),director={play:vi.fn(),generation:1}
    const audio=new ExplorationAudio(director as never,()=>20,metric)
    audio.play("fallGold",undefined,{delay:100})
    audio.play("fallRare",undefined,{delay:50})
    audio.tick(20)
    expect(director.play).not.toHaveBeenCalled()
    audio.tick(70)
    expect(director.play.mock.calls[0][0]).toBe("fallRare")
    director.generation++
    audio.tick(120)
    expect(director.play).toHaveBeenCalledOnce()
    expect(director.play.mock.calls[0][4].valid()).toBe(false)
    expect(metric).toHaveBeenCalledTimes(2)
})
