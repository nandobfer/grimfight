import {it,expect,vi,afterEach} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {sustain} from "../../src/game/systems/Audio/IceLightningAudio"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {AudioDirector} from "../../src/game/systems/Audio/AudioDirector"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {windup,resolution} from "../../src/game/systems/Audio/ArcaneAudio"

it("o cravamento da lâmina cancela o voo ainda em decodificação",async()=>{
    const {director,actor,scene,sources}=fixture()
    Object.assign(actor,{scene})
    Object.assign(scene,{audioDirector:director})
    const end=windup(actor,"psiThrow",actor)
    end()
    director.emit("psiCut",actor,actor)
    await settle()
    expect(sources).toHaveLength(1)
    expect([...director.mixer!.voices][0].key).toBe("psiCut")
})
afterEach(()=>{AudioDirector.current?.dispose();vi.unstubAllGlobals()})

it("interrompe um carregamento e retoma só a sustentação viva",async()=>{
    const {actor,scene,director,events,sources}=fixture()
    Object.assign(scene,{audioDirector:director})
    Object.assign(actor,{scene,name:"dranho"})
    const stop=sustain(actor,"flowBeam",actor,undefined,actor)
    stop()
    await settle()
    expect(sources).toHaveLength(0)
    const end=sustain(actor,"flowBeam",actor,undefined,actor)
    await settle()
    expect(sources[0]).toMatchObject({loop:true,loopStart:.1,loopEnd:sounds.flowBeam.duration-.1})
    events.emit("pause")
    expect(sources[0].stop).toHaveBeenCalled()
    events.emit("resume")
    await settle()
    expect(sources).toHaveLength(2)
    end()
    expect(sources[1].stop).toHaveBeenCalled()
})
it("agrupa escudos só após o mixer iniciar e bloqueia confirmação duplicada",async()=>{
    const {director,events,actor}=fixture()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    for(const id of [1,2,2]) director.emit("skyWard",actor,actor,false,undefined,id)
    await settle()
    expect(metric).toHaveBeenCalledWith("skill_played",1)
    expect(metric).toHaveBeenCalledWith("skill_grouped",1)
    expect(metric).toHaveBeenCalledWith("skill_suppressed",1)
    expect(director.mixer!.voices.size).toBe(1)
})
it("o último colapso letal termina após idle, sem manter sucção",async()=>{
    const {director,events,actor}=fixture()
    director.startPersistent("hole","massHole",actor)
    const result=resolution("massCollapse")
    director.emit(result.key,actor,actor,false,undefined,result.occurrence,undefined,undefined,undefined,result)
    events.emit("gamestate","idle")
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["massCollapse"])
})
it("duas confirmações simultâneas usam variantes diferentes",async()=>{
    const {director,actor}=fixture()
    for(let i=0;i<2;i++){
        const result=resolution("die6")
        director.emit(result.key,actor,actor,false,actor,result.occurrence,undefined,undefined,undefined,result)
    }
    await settle()
    expect(new Set([...director.mixer!.voices].map(v=>v.file)).size).toBe(2)
})
it("o mixer detecta início sem decisão mesmo quando o pedido contorna o diretor",async()=>{
    const {director,events}=fixture()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    const mixer=director.mixer!
    const file="die.mp3"
    const buffer=await mixer.cache.get(file)
    expect(mixer.start({key:"die6",file,channel:"combat",priority:2,preview:false,stop:vi.fn()},buffer!,0,1,0)).toBe(true)
    expect(metric).toHaveBeenCalledWith("skill_early",1)
})
it("resultado previsto ou pedido pela réplica não inicia som",async()=>{
    const {director,actor,scene,sources}=fixture()
    director.play("die6",actor,actor,false,{occurrence:5})
    scene.isAdventureReplica=true
    director.emit("die6",actor,actor,false,actor,5)
    await settle()
    expect(sources).toHaveLength(0)
})
it("protege um contato local quando todos os canais de combate estão ocupados",async()=>{
    const {director,actor}=fixture()
    const keys=["skyCup","skyArcher","skyDragon","massMark","massBreak","flowCut","massArrow","fateOrb",
        "psiShield","massFlight","skyCharge","fateDrop"] as const
    for(const key of keys) director.play(key,actor,actor)
    await settle()
    const voices=director.mixer!.voices
    expect(voices.size).toBe(budget.combat)
    director.emit("massHit",actor,actor,false,actor)
    await settle()
    expect(voices.size).toBe(budget.combat)
    expect([...voices].some(v=>v.key==="massHit" && v.priority===1)).toBe(true)
})
it.each(["rede","decoder"])("falha de %s descarta sem contar início nem bloquear a variante seguinte",async stage=>{
    const {director,actor,fetch,context,events}=fixture()
    await settle()
    const metric=vi.fn()
    events.on("audio-metric",metric)
    if(stage==="rede") fetch.mockRejectedValueOnce(Error("offline"))
    else context.decodeAudioData.mockRejectedValueOnce(Error("decode"))
    const first=resolution("die1")
    director.emit(first.key,actor,actor,false,actor,first.occurrence,undefined,undefined,undefined,first)
    await settle()
    expect(metric).toHaveBeenCalledWith("skill_dropped",1)
    expect(metric).not.toHaveBeenCalledWith("skill_played",1)
    const second=resolution("die1")
    director.emit(second.key,actor,actor,false,actor,second.occurrence,undefined,undefined,undefined,second)
    await settle()
    expect(metric).toHaveBeenCalledWith("skill_played",1)
})
