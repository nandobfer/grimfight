import {afterEach,it,expect,vi} from "vitest"
import {fixture,settle} from "../support/audioFixture"
import {sustain} from "../../src/game/systems/Audio/FrostForestAudio"
import {budget} from "../../src/game/systems/Audio/AudioMixer"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import {DungeonAudio} from "../../src/game/systems/Audio/DungeonAudio"
import type {Game} from "../../src/game/scenes/Game"
import {strikes13,type Strike13} from "../../src/game/systems/Audio/FrostForestAudioCatalog"
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals()})
it.each(["cena","jogo"])("reinicia a medição se a pausa de %s interrompe a primeira carga",async scope=>{
    const {actor,director,events,scene,context}=fixture()
    await settle()
    Object.assign(scene,{appearance:{theme:"forgotten-forest"}})
    const dungeon=new DungeonAudio(scene as unknown as Game,director)
    const clock=vi.spyOn(performance,"now").mockReturnValue(10)
    const metric=vi.fn()
    events.on("audio-metric",metric)
    let finish!:()=>void
    context.decodeAudioData.mockImplementationOnce(()=>new Promise(resolve=>{
        finish=()=>resolve({length:100,numberOfChannels:2})
    }))
    dungeon.tick(false,actor)
    await settle()
    const emitter=scope==="cena"?events:scene.game.events
    emitter.emit("pause")
    finish()
    await settle()
    expect(director.mixer!.cache.ready(sounds["wood-bed"].files[0])).toBeDefined()
    expect(metric).not.toHaveBeenCalledWith("wood_active",1)
    clock.mockReturnValue(120010)
    emitter.emit("resume")
    scene.combatClock.nowMs+=100
    dungeon.tick(false,actor)
    await settle()
    expect(metric).toHaveBeenCalledWith("wood_active",1)
    expect(metric).toHaveBeenCalledWith("wood_ms",0)
    events.emit("shutdown")
})
it.each(["B","C"] as const)("sem cache, toca só %s quando ela termina primeiro durante a recuperação",async first=>{
    const {actor,director,events,context}=fixture()
    await settle()
    const mixer=director.mixer!
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    const [a,b,c]=sounds["wood-detail"].files
    director.play("wood-detail",actor)
    await settle()
    expect([...mixer.voices].map(v=>v.file)).toEqual([a])
    mixer.stop()
    context.decodeAudioData.mockRejectedValueOnce(new Error("B indisponível"))
    await mixer.cache.get(b)
    const finish={} as Record<"B"|"C",()=>void>
    for(const id of ["B","C"] as const){
        context.decodeAudioData.mockImplementationOnce(()=>new Promise(resolve=>{
            finish[id]=()=>resolve({length:100,numberOfChannels:2})
        }))
    }
    const start=vi.spyOn(mixer,"start")
    clock.mockReturnValue(10000)
    director.play("wood-detail",actor)
    await settle()
    clock.mockReturnValue(10020)
    finish[first]()
    await settle()
    expect([...mixer.voices].map(v=>v.file)).toEqual([first==="B"?b:c])
    clock.mockReturnValue(first==="B"?10120:10040)
    finish[first==="B"?"C":"B"]()
    await settle()
    expect(start).toHaveBeenCalledOnce()
    expect(mixer.cache.ready(b)).toBeDefined()
    expect(mixer.cache.ready(c)).toBeDefined()
    events.emit("shutdown")
})
it("toca C em cache sem esperar pela recuperação lenta de B",async()=>{
    const {actor,director,events,context}=fixture()
    await settle()
    const mixer=director.mixer!
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    const [a,b,c]=sounds["wood-detail"].files
    await mixer.cache.get(c)
    context.decodeAudioData.mockRejectedValueOnce(new Error("B indisponível"))
    await mixer.cache.get(b)
    const playing=()=>[...mixer.voices].map(v=>v.file)
    for(const time of [10000,30000,50000]){
        clock.mockReturnValue(time)
        mixer.stop()
        director.play("wood-detail",actor)
        await settle()
        expect(playing()).toEqual([a])
        mixer.stop()
        clock.mockReturnValue(time+10000)
        context.decodeAudioData.mockImplementationOnce(async()=>{
            clock.mockReturnValue(time+10000+budget.late+20)
            throw new Error("B demorou")
        })
        director.play("wood-detail",actor)
        expect(playing()).toEqual([c])
        await settle()
        expect(performance.now()).toBe(time+10000+budget.late+20)
        expect(mixer.cache.failures.has(b)).toBe(true)
        expect(playing()).toEqual([c])
    }
    events.emit("shutdown")
})
it("alterna A e C mesmo quando B volta a falhar a cada tentativa espaçada",async()=>{
    const {actor,director,events,context}=fixture()
    await settle()
    const mixer=director.mixer!
    const clock=vi.spyOn(performance,"now")
    const [a,b,c]=sounds["wood-detail"].files
    for(const [index,expected] of [a,c,a,c,a,c,a,c,a,b].entries()){
        clock.mockReturnValue(index*10000)
        mixer.stop()
        if(expected===c && index<7)context.decodeAudioData.mockRejectedValueOnce(new Error("B corrompida"))
        director.play("wood-detail",actor)
        await settle()
        expect([...mixer.voices].map(v=>v.file)).toEqual([expected])
        if(expected===c && index<7)expect(mixer.cache.failures.has(b)).toBe(true)
        if(index===7)expect(mixer.cache.ready(b)).toBeDefined()
    }
    expect(mixer.cache.failures.has(b)).toBe(false)
    events.emit("shutdown")
})
it("descarta a alternativa decodificada após o prazo original do detalhe",async()=>{
    const {actor,director,events,context}=fixture()
    await settle()
    const clock=vi.spyOn(performance,"now").mockReturnValue(0)
    context.decodeAudioData.mockImplementationOnce(async()=>{
        clock.mockReturnValue(budget.late-1)
        throw new Error("decode")
    }).mockImplementationOnce(async()=>{
        clock.mockReturnValue(budget.late+1)
        return {length:100,numberOfChannels:2}
    })
    director.play("wood-detail",actor)
    await settle()
    const mixer=director.mixer!
    expect(mixer.cache.ready(sounds["wood-detail"].files[1])).toBeDefined()
    expect(mixer.voices.size).toBe(0)
    events.emit("shutdown")
})
it("mantém A fora da rotação após falha de B e recusa de C e recupera B após o prazo",async()=>{
    const {actor,director,events,context}=fixture()
    await settle()
    const mixer=director.mixer!
    const clock=vi.spyOn(performance,"now").mockReturnValue(100)
    const [a,b,c]=sounds["wood-detail"].files
    const play=async()=>{
        director.play("wood-detail",actor)
        await settle()
    }
    await play()
    expect([...mixer.voices].map(v=>v.file)).toEqual([a])
    context.decodeAudioData.mockRejectedValueOnce(new Error("decode"))
    const start=vi.spyOn(mixer,"start").mockReturnValueOnce(false)
    await play()
    expect(mixer.cache.failures.has(b)).toBe(true)
    expect(start.mock.calls[0][0].file).toBe(c)
    expect([...mixer.voices].map(v=>v.file)).toEqual([a])
    await play()
    expect([...mixer.voices].map(v=>v.file)).toEqual([a,c])
    clock.mockReturnValue(10100)
    for(const expected of [a,c,a,b]){
        mixer.stop()
        await play()
        expect([...mixer.voices].map(v=>v.file)).toEqual([expected])
    }
    expect(mixer.cache.failures.has(b)).toBe(false)
    events.emit("shutdown")
})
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
    for(const file of sounds["root-hold"].files)context.decodeAudioData.mockRejectedValueOnce(new Error(file))
    const clock=vi.spyOn(performance,"now").mockReturnValue(100)
    sustain(director,actor,"root",9,()=>true)
    await settle()
    expect(director.mixer!.voices.size).toBe(0)
    clock.mockReturnValue(10100)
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
