import { fixture, settle } from "../support/audioFixture"
import { it, expect, vi, afterEach } from "vitest"
import { AudioDirector, preparation, spatial } from "../../src/game/systems/Audio/AudioDirector"
import { AudioSettings, audioSettings, defaults } from "../../src/game/systems/Audio/AudioSettings"
import { sounds } from "../../src/game/systems/Audio/AudioCatalog"
import { budget } from "../../src/game/systems/Audio/AudioMixer"
import { AdventureCombatState } from "../../src/game/systems/Adventure/AdventureCombatState"
import { Lifetime } from "../../src/game/tools/Lifetime"
import type { Creature } from "../../src/game/creature/Creature"
afterEach(() => {
    AudioDirector.current?.dispose()
    audioSettings.update(defaults, false)
    vi.unstubAllGlobals()
})

it("valida preferências por campo e mantém as mudanças sem acesso ao disco", () => {
    const prefs = new AudioSettings()
    vi.stubGlobal("localStorage", {
        getItem: () => JSON.stringify({ master: 12, combat: -5, muted: "false" }),
        setItem: () => {
            throw Error()
        },
    })
    expect(prefs.read()).toEqual({ ...defaults, master: 12 })
    prefs.update({ muted: true })
    expect(prefs.read().muted).toBe(true)
    prefs.update(defaults)
    expect(prefs.read()).toEqual(defaults)
})

it("mantém o impacto instantâneo e cancela uma preparação junto do modificador", async () => {
    const { director, actor, scene, sources } = fixture()
    const scope = new Lifetime()
    director.emit("explosion", actor, actor)
    await settle()
    expect(sources[0].start).toHaveBeenCalledWith(0, 0.332, undefined)
    director.prepare(actor, 500, scope)
    scene.combatClock.nowMs = 380
    scene.events.emit("preupdate")
    await settle()
    const t = preparation(120, 1)
    expect(t.offset + t.duration).toBeCloseTo(sounds.explosion.impact)
    expect(sources[1].start).toHaveBeenCalledWith(0, t.offset, t.duration)
    scope.dispose()
    expect(sources[1].stop).toHaveBeenCalledOnce()
    expect(scene.events.listenerCount("preupdate")).toBe(0)
})

it("mantém eventos confirmados do anfitrião mesmo silenciado e exclui previsão e origens ocultas", async () => {
    const { director, scene, events, actor, sources } = fixture()
    const send = vi.fn()
    events.on("adventure-action", send)
    audioSettings.update({ muted: true }, false)
    director.emit("arrow", actor, actor, true)
    director.emit("arrowHit", { x: -10, y: 0 }, actor)
    audioSettings.update(defaults, false)
    scene.isAdventureReplica = true
    director.emit("arrow", actor, actor)
    await settle()
    expect(sources).toHaveLength(0)
    expect(send).toHaveBeenCalledExactlyOnceWith(actor, "arrow", { x: 5, y: 3 }, true, undefined)
    expect(spatial({ x: 905, y: 3 }, actor, 400, true)).toMatchObject({ pan: 1 })
    expect(spatial({ x: 905, y: 3 }, actor, 400, true).volume).toBeLessThan(spatial(actor, actor, 400, true).volume)
})

it("agrupa contatos e descarta sons bloqueados, pausados e pendentes ao encerrar", async () => {
    const { director, scene, context, events, actor, sources } = fixture()
    context.state = "suspended"
    director.play("slash", actor)
    context.state = "running"
    director.play("block", actor)
    director.play("block", actor)
    await settle()
    expect(sources).toHaveLength(1)
    expect(director.grouped).toBe(1)
    events.emit("pause")
    scene.game.events.emit("pause")
    events.emit("resume")
    director.play("gold")
    await settle()
    expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(sources).toHaveLength(1)
    scene.game.events.emit("resume")
    director.play("arrow", actor)
    events.emit("shutdown")
    await settle()
    expect(sources).toHaveLength(1)
    expect(events.eventNames()).toHaveLength(0)
    expect(scene.game.events.eventNames()).toHaveLength(0)
    expect(AudioDirector.current).toBeUndefined()
})

it("compara variantes, respeita parada e protege vozes de alta prioridade", async () => {
    const { director, sources, actor } = fixture()
    director.preview("arrow", -1, true)
    await settle()
    for (const file of sounds.arrow.files) {
        expect([...director.mixer!.voices][0].file).toBe(file)
        sources.at(-1)!.onended!()
        await settle()
    }
    director.stopPreview()
    expect(director.mixer!.voices.size).toBe(0)
    for (let i = 0; i < sounds.death.limit; i++) director.play("death", { x: i * 150, y: 0 }, actor)
    await settle()
    director.play("death", { x: 900, y: 0 })
    await settle()
    expect(director.mixer!.voices.size).toBe(sounds.death.limit)
    expect([...director.mixer!.voices].every((v) => v.priority === 1)).toBe(true)
})

it.each(["na entrada", "durante o carregamento"])("preserva a primeira reprodução para a Interface com Combate zerado %s", async (quando) => {
    if (quando === "na entrada") audioSettings.update({ combat: 0 }, false)
    const { director, actor, events, sources } = fixture()
    const metrics: string[] = []
    events.on("audio-metric", (key: string) => metrics.push(key))
    const scope = new Lifetime()
    director.prepare(actor, sounds.explosion.impact * 1000, scope)
    events.emit("preupdate")
    if (quando === "durante o carregamento") audioSettings.update({ combat: 0 }, false)
    await settle()
    expect(metrics).toEqual([])
    expect(sources).toHaveLength(0)
    director.play("gold")
    await settle()
    expect(metrics).toEqual(["requests", "played"])
    expect([...director.mixer!.voices].map(v => v.channel)).toEqual(["interface"])
    scope.dispose()
})

it("contabiliza o pedido da preparação expulsa por outra explosão", async () => {
    const { director, actor, events, sources } = fixture()
    const metrics: string[] = []
    events.on("audio-metric", (key: string) => metrics.push(key))
    const scope = new Lifetime()
    director.prepare(actor, sounds.explosion.impact * 1000, scope)
    events.emit("preupdate")
    await settle()
    expect(metrics.filter(k => k === "requests")).toHaveLength(1)
    for (let i = 0; i < sounds.explosion.limit; i++) {
        director.emit("explosion", actor, actor)
        await settle()
    }
    expect(sources[0].stop).toHaveBeenCalledOnce()
    scope.dispose()
    expect(metrics.filter(k => k === "requests")).toHaveLength(sounds.explosion.limit + 1)
    expect(metrics.filter(k => k === "dropped")).toHaveLength(1)
})

it("reserva a mesma variante para a preparação e o impacto da reconjuração",async()=>{
    const {director, actor, events, scene, sources}=fixture()
    director.emit("explosion",actor,actor)
    await settle()
    sources[0].onended!()
    const scope=new Lifetime()
    const commit=director.prepare(actor,500,scope)!
    scene.combatClock.nowMs=168
    events.emit("preupdate")
    await settle()
    const file=[...director.mixer!.voices][0].file
    expect(file).toBe(sounds.explosion.files[1])
    expect(sources[1].start).toHaveBeenCalledWith(0,0,sounds.explosion.impact)
    scene.combatClock.nowMs=500
    events.emit("preupdate")
    const castAbility=vi.fn(()=>director.emit("explosion",actor,actor))
    Object.assign(actor,{scene,health:1,castAbility})
    const combat=new AdventureCombatState(actor,vi.fn())
    combat.recasts.push({due:500,multiplier:1,prepared:commit})
    combat.resolveRecasts(scene.combatClock.nowMs)
    expect([...director.mixer!.voices].map(v=>v.file)).toEqual([file])
    expect(sources[2].start).toHaveBeenCalledWith(0,sounds.explosion.impact,undefined)
    combat.recasts.push({due:600,multiplier:1})
    combat.resolveRecasts(600)
    expect(castAbility).toHaveBeenCalledTimes(2)
    scope.dispose()
})

it.each([true,false])("preserva somente a morte terminal na pausa, cache pronto: %s", async (warm)=>{
    const {director, actor, events, sources}=fixture()
    if(warm) await settle()
    director.emit("heal",actor,actor)
    director.emit("death",actor,actor)
    director.terminal([{unit:actor}])
    director.result("defeat","gold")
    events.emit("gamestate","idle")
    events.emit("pause")
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["death"])
    const death=sources.at(-1)!
    expect(death.stop).not.toHaveBeenCalled()
    events.emit("shutdown")
    expect(death.stop).toHaveBeenCalledOnce()
})

it("sinaliza o fim ao vivo sem promover a morte de um inimigo e arbitra uma única vez", async () => {
    const {director, events, actor, scene} = fixture()
    scene.isAdventureReplica = true
    await settle()
    const metrics = vi.fn()
    events.on("audio-metric",metrics)
    director.play("death",actor,{x:1} as Creature)
    director.terminal([{unit:actor}])
    director.result("defeat","gameOver")
    director.result("defeat","gold")
    events.emit("gamestate","idle")
    events.emit("pause")
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["gameOver"])
    expect(metrics.mock.calls.map(([k])=>k).filter(k=>k.startsWith("result_"))).toEqual([
        "result_confirmed","result_played","result_duplicate","result_conflict"
    ])
})

it.each([true,false])("pausa comum interrompe vitória e cancela a decodificação; cache pronto: %s", async warm => {
    const {director, events, sources} = fixture()
    if (warm) await settle()
    director.progression.victory(true)
    expect(sources).toHaveLength(warm ? 1 : 0)
    events.emit("pause")
    expect(director.mixer!.voices.size).toBe(0)
    await settle()
    if (warm) expect(sources[0].stop).toHaveBeenCalledOnce()
    expect(director.mixer!.voices.size).toBe(0)
    events.emit("resume")
    director.progression.victory(true)
    await settle()
    expect(sources).toHaveLength(warm ? 1 : 0)
})

it("cancelamento da vitória também remove os complementos agendados", async () => {
    const {director, events, sources} = fixture()
    await settle()
    vi.useFakeTimers()
    try {
        director.progression.victory(true)
        events.emit("pause")
        events.emit("resume")
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(1)
        expect(director.mixer!.voices.size).toBe(0)
    } finally { vi.useRealTimers() }
})

it.each(["mute","context"])("prepara o cache ao recuperar áudio via %s e antecipa mesmo após atraso", async recovery => {
    audioSettings.update({muted:true},false)
    const {director, context, sources} = fixture()
    const cache = director.mixer!.cache
    const [first, second] = sounds.roundStart.files
    expect(cache.status(first)).toBe("sob demanda")
    vi.useFakeTimers()
    try {
        context.decodeAudioData.mockImplementation(() => new Promise(resolve =>
            setTimeout(() => resolve({length:100,numberOfChannels:2}), budget.late + 1)))
        if (recovery === "context") context.state = "suspended"
        audioSettings.update(defaults,false)
        if (recovery === "context") {
            context.state = "running"
            context.dispatchEvent(new Event("statechange"))
        }
        expect(cache.status(first)).toBe("carregando")
        director.progression.start(1)
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(0)
        for (const file of [second,sounds.levelUp.files[0],sounds.roundVictory.files[0]])
            expect(cache.status(file)).toBe("pronto")
        vi.advanceTimersByTime(sounds.roundStart.groupMs)
        director.progression.start(2)
        expect(sources).toHaveLength(1)
        expect([...director.mixer!.voices].map(v=>v.file)).toEqual([second])
        await vi.runAllTimersAsync()
        expect(sources).toHaveLength(1)
    } finally { vi.useRealTimers() }
})

it("descarta decodificação na restauração e volta a tocar apenas na rodada seguinte", async () => {
    const {director, events, sources} = fixture()
    director.progression.victory(true)
    director.resetProgression()
    await settle()
    expect(sources).toHaveLength(0)
    events.emit("gamestate","fighting")
    director.progression.start(2)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.key)).toEqual(["roundStart"])
})

it("falha de carregamento não repete o resultado nem impede o próximo", async () => {
    const {director, events, sources} = fixture()
    await settle()
    const metrics = vi.fn()
    events.on("audio-metric",metrics)
    vi.spyOn(director.mixer!.cache,"ready").mockReturnValueOnce(undefined)
    vi.spyOn(director.mixer!.cache,"get").mockResolvedValueOnce(undefined)
    director.progression.loss(true)
    await settle()
    expect(metrics).toHaveBeenCalledWith("result_dropped",1)
    director.progression.loss(true)
    expect(sources).toHaveLength(0)
    events.emit("gamestate","fighting")
    director.progression.loss(true)
    await settle()
    expect(sources).toHaveLength(1)
})

it("expulsa golpe comum por perigo local e contabiliza expulsão e recusa",async()=>{
    const {director,actor,events}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    const enemy={x:300,y:0} as Creature
    for(let i=0;i<sounds.arrowHit.limit;i++) director.emit("arrowHit",{x:i*200,y:0},actor)
    await settle()
    director.emit("arrowHit",{x:1400,y:0},enemy)
    await settle()
    expect(director.dropped).toBe(1)
    director.emit("arrowHit",actor,enemy,false,actor)
    await settle()
    expect([...director.mixer!.voices].map(v=>v.priority)).toContain(1)
    events.emit("pause")
    expect(director.dropped).toBe(2)
    expect(metrics.mock.calls.filter(([m])=>m==="dropped")).toHaveLength(2)
})

it("prioriza o contato no herói quando outras famílias ocupam todo o canal",async()=>{
    const {director,actor}=fixture()
    const voices=director.mixer!.voices
    let n=0
    for(const key of ["slash","steel","block","arrow","fireball","fireHit"] as const) {
        for(let i=0;i<sounds[key].limit && n<budget.combat;i++) {
            director.emit(key,{x:200*n++,y:0},actor)
        }
    }
    await settle()
    expect(voices.size).toBe(budget.combat)
    expect(director.dropped).toBe(0)
    director.emit("arrowHit",actor,{x:500,y:0} as Creature,false,actor)
    await settle()
    expect(voices.size).toBe(budget.combat)
    expect([...voices].some(v=>v.key==="arrowHit" && v.priority===1)).toBe(true)
    expect(director.dropped).toBe(1)
})

it("agrupa uma área só depois de iniciar a voz representativa",async()=>{
    const {director,events,actor}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    director.emit("hit-cut-bone",actor,actor,false,actor)
    director.emit("hit-cut-stone",actor,actor,false,actor)
    expect(metrics.mock.calls.flat()).not.toContain("impact_grouped")
    await settle()
    expect(metrics).toHaveBeenCalledWith("impact_played",1)
    expect(metrics).toHaveBeenCalledWith("impact_grouped",1)
    expect(director.mixer!.voices.size).toBe(1)
})

it("uma salva mantém a prioridade do herói mesmo com um crítico anterior em outro alvo",async()=>{
    const {director,actor,sources}=fixture()
    const enemy={x:10,y:3} as Creature
    director.emit("critical-pierce-flesh",enemy,enemy,false,enemy,12)
    director.emit("arrowHit",actor,enemy,false,actor,12)
    director.emit("absorb",enemy,enemy,false,enemy,12)
    await settle()
    expect(sources).toHaveLength(1)
    expect([...director.mixer!.voices][0]).toMatchObject({key:"arrowHit",priority:1})
    expect(director.grouped).toBe(2)
})

it("a salva ainda agrupa após o fim do primeiro som e deixa passar uma ameaça local posterior",async()=>{
    const {director,scene,actor,sources}=fixture()
    const enemy={x:10,y:3} as Creature
    const clock=vi.spyOn(performance,"now").mockReturnValue(1000)
    try{
        director.emit("arrowHit",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources[0].start).toHaveBeenCalledOnce()
        clock.mockReturnValue(1160)
        scene.combatClock.nowMs=160
        director.emit("hit-pierce-bone",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources).toHaveLength(1)
        sources[0].onended!()
        expect(director.mixer!.voices.size).toBe(0)
        clock.mockReturnValue(1800)
        scene.combatClock.nowMs=800
        director.emit("absorb",enemy,enemy,false,enemy,14)
        await settle()
        expect(sources).toHaveLength(1)
        director.emit("arrowHit",actor,enemy,false,actor,14)
        await settle()
        expect(sources).toHaveLength(2)
        expect([...director.mixer!.voices][0].priority).toBe(1)
        expect(director.grouped).toBe(2)
    }finally{clock.mockRestore()}
})

it("não atribui cobertura a uma área sem decodificação nem mistura ocorrências",async()=>{
    const {director,events,actor,context}=fixture()
    const metrics=vi.fn()
    events.on("audio-metric",metrics)
    context.decodeAudioData.mockRejectedValue(new Error("invalid"))
    for(const id of [1,1,2]) director.emit("hit-crush-stone",actor,actor,false,actor,id)
    await settle()
    expect(metrics).toHaveBeenCalledWith("impact_dropped",2)
    expect(metrics).toHaveBeenCalledWith("impact_dropped",1)
    expect(metrics.mock.calls.flat()).not.toContain("impact_grouped")
})

it("isola efeitos persistentes por identidade inclusive durante a decodificação",async()=>{
    const {director,actor,events}=fixture()
    const original=sounds.freeze.mode
    try {
        sounds.freeze.mode="persistent"
        for(const id of ["a","a","b","c"]) director.startPersistent(id,"freeze",actor,actor)
        director.stopPersistent("c")
        await settle()
        expect(director.mixer!.voices.size).toBe(2)
        director.mixer!.ctx.dispatchEvent(new Event("statechange"))
        expect(director.mixer!.voices.size).toBe(2)
        events.emit("pause")
        expect(director.mixer!.voices.size).toBe(0)
        director.stopPersistent("a")
        director.stopPersistent("a")
        events.emit("resume")
        await settle()
        expect(director.mixer!.voices.size).toBe(1)
        director.stopPersistent("b")
        expect(director.mixer!.voices.size).toBe(0)
    } finally { sounds.freeze.mode=original }
})

it("compartilha downloads e permite nova tentativa após falha de rede ou de decodificação", async () => {
    const { director, context, fetch } = fixture()
    const cache = director.mixer!.cache
    await settle()
    fetch.mockClear()
    fetch.mockRejectedValueOnce(Error())
    const file = sounds.arrow.files[1]
    await Promise.all([cache.get(file), cache.get(file)])
    expect(fetch).toHaveBeenCalledOnce()
    expect(cache.status(file)).toBe("falha de rede")
    context.decodeAudioData.mockRejectedValueOnce(Error())
    await cache.get(file, true)
    expect(cache.status(file)).toBe("falha de decodificação")
    await cache.get(file, true)
    expect(cache.status(file)).toBe("pronto")
})
