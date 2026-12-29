import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
import { startAnalytics } from "../../src/platform/analytics"
import {fixture,settle} from "../support/audioFixture"
import {resolution} from "../../src/game/systems/Audio/ArcaneAudio"
import {sounds} from "../../src/game/systems/Audio/AudioCatalog"
import { AdventureMusic } from "../../src/game/systems/Audio/AdventureMusic"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import type { Creature } from "../../src/game/creature/Creature"
import { fixture as musicFixture,settle as musicSettle } from "../game-audio/musicFixture"
import type { Launch } from "../../src/game/systems/Adventure/AdventureTypes"

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
})

function browser() {
    vi.useFakeTimers()
    const track = vi.fn(async (_payload: object) => {})
    const script = { dataset: {}, onload: undefined as undefined | (() => void) }
    const appendChild = vi.fn()
    vi.stubGlobal("window", Object.assign(new EventTarget(), { umami: { track }, setInterval, clearInterval }))
    vi.stubGlobal("document", { createElement: () => script, head: { appendChild }, referrer: "https://private.example/secret" })
    vi.stubGlobal("navigator", { onLine: true })
    vi.stubGlobal("location", new URL("https://grimfight.com.br/?seed=private#aventura=secret"))
    const bus = new EventEmitter()
    const scene = {
        game: { loop: { actualFps: 46.3 }, isPaused: false }, sys: { isActive: () => true },
        events: new EventEmitter(), arenaDebug: { active: false }, isDebugSessionActive: () => false,
    }
    return { script, appendChild, track, bus, scene }
}

it("S26 mantém a associação local entre janelas e descarta duplicatas e dados livres",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const entry={name:"private-track"}
    const send=(event:string,ms=0)=>scene.events.emit("music-s26","boss",event,entry,ms)
    send("eligible")
    send("eligible")
    send("selection_failed")
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_s26_eligible:1,music_s26_selection_failed:1}})
    send("matched",234)
    send("matched",321)
    send("interruptions")
    send("private-track")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_s26_matched:1,music_s26_boss_matched:1,
        music_s26_transition_ms:234,music_s26_transitions:1,music_s26_interruptions:1}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("private-track")
})

it("agrega a música da aventura por janela, descarta campos livres e limita excedentes",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const encounter={}
    const send=(key:string,n=1)=>scene.events.emit("music-adventure",key,n,encounter)
    send("eligible")
    send("king")
    send("matched")
    send("active_ms",2147483649)
    scene.arenaDebug.active=true
    send("interruptions")
    scene.arenaDebug.active=false
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{samples:12,music_adv_eligible:1,
        music_adv_matched:1,music_adv_active_ms:2147483647,music_adv_overflow:2}})
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/king|interruptions/)
    send("changes")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{samples:0,music_adv_changes:1}})
    expect(scene.events.listenerCount("music-adventure")).toBe(0)
})

it.each([true,false])("vincula cobertura ao mesmo encontro aceito antes da decodificação: início online %s",async online=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const {ctx}=musicFixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const a=new AdventureMusic("dark-dungeon",{} as Creature,(...args)=>scene.events.emit("music-adventure",...args))
    const battle={phase:"battle",rage:false,revision:1,near:false,shop:false} as const
    const tick=()=>a.tick(d,100,100,battle,()=>"skeleton_king")
    vi.stubGlobal("navigator",{onLine:online})
    tick()
    expect(d.sounding("king")).toBe(false)
    if(online){
        vi.advanceTimersByTime(60000)
        expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_adv_eligible:1}})
        scene.events.emit("music-adventure","active_ms",123)
        const sent=track.mock.calls.length
        vi.stubGlobal("navigator",{onLine:false})
        window.dispatchEvent(new Event("pagehide"))
        expect(track).toHaveBeenCalledTimes(sent)
    }
    vi.stubGlobal("navigator",{onLine:true})
    window.dispatchEvent(new Event("pageshow"))
    await musicSettle()
    expect(d.sounding("king")).toBe(true)
    tick()
    tick()
    a.close()
    stop()
    const totals=(field:string)=>track.mock.calls.reduce((sum,[p])=>sum+((p as {data?:Record<string,number>}).data?.[field]??0),0)
    expect(totals("music_adv_eligible")).toBe(Number(online))
    expect(totals("music_adv_matched")).toBe(Number(online))
    expect(totals("music_adv_stable_count")).toBe(1)
})

it("rejeita cobertura quando a própria janela de elegibilidade foi descartada no pagehide",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const encounter={}
    scene.events.emit("music-adventure","eligible",1,encounter)
    vi.stubGlobal("navigator",{onLine:false})
    window.dispatchEvent(new Event("pagehide"))
    vi.stubGlobal("navigator",{onLine:true})
    window.dispatchEvent(new Event("pageshow"))
    scene.events.emit("music-adventure","matched",1,encounter)
    scene.events.emit("music-adventure","changes",1)
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_adv_changes:1}})
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/music_adv_(eligible|matched)/)
})

it("consolida execuções da S09 uma vez, com limite comum e exclusão de debug e offline",()=>{
    const {track,script,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const metric=(k:string,n=1)=>scene.events.emit("audio-metric","ability_"+k,n)
    metric("signed")
    metric("grouped",2)
    metric("renewals")
    scene.arenaDebug.active=true
    metric("overlap")
    scene.arenaDebug.active=false
    Object.assign(navigator,{onLine:false})
    metric("signed")
    Object.assign(navigator,{onLine:true})
    metric("dropped",65535)
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls[2][0]).toMatchObject({name:"play_summary",data:{
        audio_ability_signed:1,audio_ability_grouped:2,audio_ability_renewals:1,audio_ability_overlap:0,
        audio_ability_dropped:65532,audio_ability_eligible:65535,audioOverflow:3,audio_ability_samples:1,audio_ability_fps:"30-49"
    }})
    stop()
})

it("conta transições da Torre uma vez, sem debug, DNT, excedentes ou campos livres",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const signal=(key:string,value=1)=>scene.events.emit("tower-music",key,value,1)
    signal("eligible")
    signal("played")
    signal("transition",23)
    signal("transition",2147483647)
    signal("secret")
    scene.arenaDebug.active=true
    signal("overlap")
    scene.arenaDebug.active=false
    vi.stubGlobal("navigator",{onLine:true,doNotTrack:"1"})
    signal("intro_restart")
    vi.stubGlobal("navigator",{onLine:true})
    vi.advanceTimersByTime(60000)
    const count=track.mock.calls.length
    stop()
    expect(track.mock.calls.length).toBe(count)
    const data=track.mock.calls.at(-1)?.[0] as {data:Record<string,number>}
    expect(Object.fromEntries(Object.entries(data.data).filter(([k])=>k.startsWith("music_")))).toEqual({
        music_tower_eligible:1,music_tower_played:1,music_tower_transition_ms:23,
        music_tower_transitions:1,music_tower_overflow:1
    })
})

it("mantém a rodada aceita entre janelas e conta a cobertura uma única vez",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const signal=(key:string,round:number)=>scene.events.emit("tower-music",key,1,round)
    vi.stubGlobal("navigator",{onLine:false})
    signal("eligible",107)
    vi.stubGlobal("navigator",{onLine:true})
    signal("played",107)
    signal("eligible",108)
    signal("played",107)
    signal("played",108)
    signal("played",108)
    vi.advanceTimersByTime(59999)
    signal("eligible",109)
    vi.advanceTimersByTime(1)
    const summary=()=> (track.mock.calls.at(-1)?.[0] as {data:Record<string,number>}).data
    expect(summary()).toMatchObject({music_tower_eligible:1,music_tower_played:1})
    expect(Object.keys(summary()).filter(key=>key.startsWith("music_tower_")).sort())
        .toEqual(["music_tower_eligible","music_tower_played"])
    signal("played",109)
    signal("played",109)
    vi.advanceTimersByTime(60000)
    expect(summary()).toMatchObject({music_tower_eligible:1,music_tower_played:1})
    signal("eligible",110)
    signal("played",109)
    scene.events.emit("round-resolved","defeat")
    signal("played",110)
    vi.advanceTimersByTime(60000)
    expect(summary().music_tower_eligible).toBe(1)
    expect(summary().music_tower_played).toBeUndefined()
    signal("eligible",111)
    signal("eligible",112)
    stop()
    expect(summary().music_tower_eligible).toBe(2)
    expect(summary().music_tower_played).toBeUndefined()
})

it("agrega bestiário por janela, com pico, FPS, lotes, privacidade e encerramento",()=>{
    const {track,script,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const metric=(key:string,count=1)=>scene.events.emit("audio-metric","best_"+key,count)
    metric("requests",70000);metric("dropped",69999);metric("played")
    metric("peak",3);metric("peak",1);metric("secret")
    scene.arenaDebug.active=true
    metric("signed")
    scene.arenaDebug.active=false
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls[2][0]).toMatchObject({name:"play_summary",data:{
        audio_best_requests:65535,audio_best_dropped:65535,audio_best_played:1,audio_best_signed:0,
        audio_best_samples:1,audio_best_fps:"30-49",audio_best_peak:3,audioOverflow:8929,
    }})
    metric("signed");metric("eligible")
    stop()
    expect(track.mock.calls[3][0]).toMatchObject({data:{audio_best_signed:1,audio_best_eligible:1,audio_best_samples:0}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("secret")
})

it("inclui música do menu uma vez e ignora debug e DNT", () => {
    const { script, track, bus, scene } = browser()
    const a = startAnalytics(true)!
    const stopMenu = a.observeMenu()
    script.onload!()
    a.recordMusic("attempt")
    a.recordMusic("start",73)
    expect(track).not.toHaveBeenCalled()
    const stop = a.observe({kind:"continue"},bus)
    bus.emit("game-ready",scene)
    scene.arenaDebug.active = true
    a.recordMusic("cache")
    scene.arenaDebug.active = false
    vi.advanceTimersByTime(60000)
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{music_attempt:1,music_start:1,musicMs:73,samples:12}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("music_cache")
    a.recordMusic("bytes",100)
    window.dispatchEvent(new Event("pagehide"))
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_bytes:100, mode:"menu"}})
    const count = track.mock.calls.length
    vi.stubGlobal("navigator",{onLine:true,doNotTrack:"1"})
    a.recordMusic("load")
    window.dispatchEvent(new Event("pagehide"))
    expect(track).toHaveBeenCalledTimes(count)
    stopMenu()
})

it("agrega masmorra em jogo ativo, limita excedentes e fecha sem revelar dados de cena",()=>{
    const {script,track,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",{...scene,appearance:{theme:"dark-dungeon"}})
    for(const key of ["entries","active","announced","timely","private"]) scene.events.emit("audio-metric",`dungeon_${key}`)
    vi.advanceTimersByTime(55000)
    expect(track).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(5000)
    expect(track.mock.calls[2][0]).toMatchObject({data:{audio_dungeon_entries:1,audio_dungeon_active:1,audio_dungeon_announced:1,
        audio_dungeon_timely:1,audio_dungeon_samples:12,audio_dungeon_fps:"30-49"}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("private")
    scene.events.emit("audio-metric","dungeon_exits")
    scene.events.emit("audio-metric","dungeon_residual",65537)
    stop()
    expect(track.mock.calls[3][0]).toMatchObject({data:{audio_dungeon_exits:1,audio_dungeon_residual:65535,audioOverflow:2}})
})

it("resume o menu uma vez e leva apenas contadores fechados para a partida", () => {
    const {track,script,bus} = browser()
    const a = startAnalytics(true)!
    const stopMenu = a.observeMenu()
    script.onload!()
    const events = track.mock.calls
    a.navigation("unlock_attempt")
    a.navigation("accepted")
    a.navigation("codigo-secreto" as never)
    expect(events).toHaveLength(0)
    window.dispatchEvent(new Event("pagehide"))
    window.dispatchEvent(new Event("pagehide"))
    expect(events).toHaveLength(1)
    expect(events[0][0]).toMatchObject({data:{mode:"menu", samples:0, averageFps:"unknown", audio_nav_accepted:1}})
    expect(JSON.stringify(events)).not.toContain("codigo-secreto")
    a.navigation("accepted")
    const stop = a.observe({kind:"continue"},bus)
    a.navigation("responded")
    window.dispatchEvent(new Event("pagehide"))
    stop()
    expect(events).toHaveLength(2)
    expect(events[1][0]).toMatchObject({data:{mode:"tower",audio_nav_accepted:1,audio_nav_responded:1}})
    stopMenu()
    expect(events).toHaveLength(2)
})

it("limita o resumo e exclui ações de debug, offline e DNT", () => {
    const {track,script,bus,scene} = browser()
    const a = startAnalytics(true)!
    const stop = a.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    scene.arenaDebug.active = true
    a.navigation("duplicates")
    scene.arenaDebug.active = false
    vi.stubGlobal("navigator",{onLine:false})
    a.navigation("duplicates")
    vi.stubGlobal("navigator",{onLine:true,doNotTrack:"1"})
    a.navigation("duplicates")
    vi.stubGlobal("navigator",{onLine:true})
    for (let i=0;i<65537;i++) a.navigation("accepted")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{audio_nav_accepted:65535,audio_nav_overflow:2}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("duplicates")
})

it("não injeta tracker no desenvolvimento, prévias, desktop, DNT ou início offline", () => {
    const { appendChild } = browser()
    expect(startAnalytics(false)).toBeUndefined()
    for (const url of ["http://grimfight.com.br/", "https://preview.grimfight.com.br/", "https://grimfight.com.br/preview/hero", "https://grimfight.com.br/?preview=a08"]) {
        vi.stubGlobal("location", new URL(url))
        expect(startAnalytics(true)).toBeUndefined()
    }
    vi.stubGlobal("location", new URL("https://grimfight.com.br/"))
    vi.stubGlobal("navigator", { onLine: false })
    expect(startAnalytics(true)).toBeUndefined()
    vi.stubGlobal("navigator", { onLine: true, doNotTrack: "1" })
    expect(startAnalytics(true)).toBeUndefined()
    vi.stubGlobal("navigator", { onLine: true })
    vi.stubGlobal("grimfightDesktop", {})
    expect(startAnalytics(true)).toBeUndefined()
    expect(appendChild).not.toHaveBeenCalled()
})

it("aguarda o script sem bloquear e envia somente páginas canônicas, sem repetir telas", () => {
    const { script, track } = browser()
    const analytics = startAnalytics(true)!
    analytics.view("menu")
    analytics.view("menu")
    analytics.view("heroes")
    expect(script).toMatchObject({ src: "https://analytics.nandoburgos.dev/script.js", async: true, referrerPolicy: "no-referrer",
        dataset: { autoTrack: "false", excludeSearch: "true", excludeHash: "true", websiteId: "f155df5b-ba2f-40bf-939c-9f8235203911" } })
    expect(track).not.toHaveBeenCalled()
    script.onload!()
    expect(track.mock.calls.map(([payload]) => payload)).toEqual(["/", "/adventure/setup"].map((path, i) => ({
        website: "f155df5b-ba2f-40bf-939c-9f8235203911", hostname: "grimfight.com.br", url: "https://grimfight.com.br" + path,
        title: i ? "Grim Fight · heroes" : "Grim Fight · menu",
    })))
    track.mockImplementationOnce(() => { throw Error("blocked") })
    expect(() => analytics.view("mode")).not.toThrow()
    vi.stubGlobal("navigator", { onLine: false })
    analytics.view("arena")
    expect(track).toHaveBeenCalledTimes(3)
})

it.each([
    {batches:[70000],overflow:4469},
    {batches:[65000,2500,2500],overflow:4469},
    {batches:[200000],overflow:65535},
])("agrega áudio por sessão e conta excedentes por impacto: $batches",({batches,overflow})=>{
    const { track, script, bus, scene } = browser()
    const stop = startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    const audioDirector={debug:false,mixer:{ctx:{state:"running"}}}
    bus.emit("game-ready",{...scene,audioDirector})
    vi.advanceTimersByTime(40)
    scene.events.emit("audio-metric","played")
    scene.events.emit("audio-metric","private")
    scene.events.emit("audio-metric","result_confirmed")
    scene.events.emit("audio-metric","result_restored")
    scene.events.emit("audio-metric","result_repeat_suppressed")
    scene.events.emit("audio-metric","result_played")
    scene.events.emit("audio-metric","level_grouped")
    scene.events.emit("audio-metric","trade_gestures")
    scene.events.emit("audio-metric","trade_accepted")
    scene.events.emit("audio-metric","trade_confirmed")
    scene.events.emit("audio-metric","impact_played")
    scene.events.emit("audio-metric","impact_grouped",3)
    scene.events.emit("audio-metric","skill_physical_played")
    scene.events.emit("audio-metric","skill_physical_grouped",2)
    scene.events.emit("audio-metric","skill_physical_dropped",4)
    scene.events.emit("audio-metric","skill_physical_motion",5)
    for(const count of batches) scene.events.emit("audio-metric","impact_dropped",count)
    scene.events.emit("audio-metric","requests")
    audioDirector.debug=true
    scene.events.emit("audio-metric","skill_physical_played")
    scene.events.emit("audio-metric","result_played")
    scene.events.emit("audio-metric","trade_confirmed")
    scene.events.emit("audio-metric","requests")
    audioDirector.debug=false
    bus.emit("game-ready",{...scene,audioDirector})
    scene.events.emit("audio-metric","played")
    expect(track).toHaveBeenCalledTimes(2)
    stop()
    expect(track).toHaveBeenCalledTimes(3)
    expect(track.mock.calls[2][0]).toMatchObject({name:"play_summary",data:{
        audio_attempt:1,audio_activated:1,audio_played:1,audioFirstMs:40,audio_requests:1,
        audio_result_confirmed:1,audio_result_played:1,audio_level_grouped:1,
        audio_result_restored:1,audio_result_repeat_suppressed:1,
        audio_trade_gestures:1,audio_trade_accepted:1,audio_trade_confirmed:1,
        audio_impact_eligible:65535,audio_impact_played:1,audio_impact_grouped:3,audio_impact_dropped:65531,
        audio_skill_physical_eligible:7,audio_skill_physical_played:1,audio_skill_physical_grouped:2,audio_skill_physical_dropped:4,audio_skill_physical_motion:5,
        audio_impact_samples:0,audio_impact_fps:"unknown",audioOverflow:overflow
    }})
    expect(JSON.stringify(track.mock.calls)).not.toContain("private")
    expect(scene.events.listenerCount("audio-metric")).toBe(0)
})

it("limita os contadores de negociação e envia só o saldo ativo em pagehide", () => {
    const {track, script, bus, scene} = browser()
    const stop = startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    scene.game.isPaused = true
    scene.events.emit("audio-metric","trade_accepted")
    scene.game.isPaused = false
    for (let i=0; i<65537; i++) scene.events.emit("audio-metric","trade_gestures")
    window.dispatchEvent(new Event("pagehide"))
    const summary = track.mock.calls.at(-1)![0] as {data: Record<string,number>}
    expect(summary.data).toMatchObject({audio_trade_gestures:65535,audioOverflow:2})
    expect(summary.data).not.toHaveProperty("audio_trade_accepted")
    const calls = track.mock.calls.length
    stop()
    expect(track).toHaveBeenCalledTimes(calls)
})

it("agrega rodadas e FPS na Torre, ignora pausas e testes e remove as assinaturas", () => {
    const { track, script, bus, scene } = browser()
    const stop = startAnalytics(true)!.observe({ kind: "continue" }, bus)
    script.onload!()
    bus.emit("game-ready", scene)
    scene.events.emit("round-resolved", "victory")
    scene.events.emit("shutdown")
    expect(scene.events.listenerCount("round-resolved")).toBe(0)
    bus.emit("game-ready", scene)
    scene.events.emit("round-resolved", "defeat")
    scene.arenaDebug.active = true
    scene.events.emit("round-resolved", "victory")
    scene.arenaDebug.active = false
    scene.game.isPaused = true
    vi.advanceTimersByTime(60000)
    expect(track).toHaveBeenCalledTimes(2)
    scene.game.isPaused = false
    vi.advanceTimersByTime(60000)
    expect(track).toHaveBeenCalledTimes(3)
    expect(track).toHaveBeenLastCalledWith(expect.objectContaining({ name: "play_summary",
        data: { mode: "tower", party: "solo", wins: 1, losses: 1, averageFps: "30-49", samples: 12 } }))
    stop()
    expect(bus.listenerCount("game-ready")).toBe(0)
    expect(scene.events.listenerCount("round-resolved")).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
})

it("agrega execuções S05, tentativas bloqueadas e excedentes sem identidades",()=>{
    const {track,script,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    scene.events.emit("audio-metric","skill_played")
    scene.events.emit("audio-metric","skill_dropped",65536)
    scene.events.emit("audio-metric","skill_jump_blocked")
    scene.events.emit("audio-metric","skill_hero_id")
    vi.advanceTimersByTime(5000)
    stop()
    const summary=track.mock.calls.at(-1)![0]
    expect(summary).toMatchObject({data:{audio_skill_eligible:65535,audio_skill_played:1,audio_skill_dropped:65534,
        audioOverflow:2,audio_skill_samples:1,audio_skill_jump_blocked:1}})
    expect(summary).not.toHaveProperty("data.audio_skill_hero_id")
})

it("mede FPS de impacto apenas no intervalo com contato da Aventura",()=>{
    const { track, script, bus, scene } = browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",{...scene,state:"fighting"})
    vi.advanceTimersByTime(10000)
    scene.game.loop.actualFps=61
    scene.events.emit("audio-metric","impact_played")
    vi.advanceTimersByTime(5000)
    stop()
    expect(track.mock.calls.at(-1)![0]).toMatchObject({data:{
        samples:3,audio_impact_samples:1,audio_impact_fps:"60+",audio_impact_eligible:1
    }})
})

it("conta transições na Aventura cooperativa, sem serializar a sala ou o estado do jogador", () => {
    const { track, script, bus, scene } = browser()
    const stop = startAnalytics(true)!.observe({ kind: "adventure", session: { id: "secret" } } as Launch, bus)
    script.onload!()
    bus.emit("game-ready", scene)
    for (const phase of ["playing", "playing", "defeat", "defeat"]) {
        bus.emit("adventure-view", { phase, expedition: { phase: "won" }, hero: "private" })
    }
    window.dispatchEvent(new Event("pagehide"))
    stop()
    expect(track).toHaveBeenCalledTimes(3)
    expect(track).toHaveBeenLastCalledWith(expect.objectContaining({ name: "play_summary",
        data: { mode: "adventure", party: "coop", wins: 1, losses: 1, averageFps: "unknown", samples: 0 } }))
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/secret|private|\?|#/)
    expect(bus.listenerCount("adventure-view")).toBe(0)
})
it("mede um pedido anterior ao resultado separado da reprodução confirmada",async()=>{
    const {director,actor,events,sources}=fixture()
    await settle()
    await director.mixer!.cache.get(sounds.die6.files[0])
    const {track,script,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",{...scene,events})
    try{
        director.emit("die6",actor,actor,false,actor,42)
        expect(sources).toHaveLength(0)
        const decision=resolution("die6",42)
        director.emit("die6",actor,actor,false,actor,42,undefined,undefined,undefined,decision)
        expect(sources).toHaveLength(1)
        stop()
        expect(track.mock.calls.at(-1)![0].data).toMatchObject({audio_skill_eligible:1,audio_skill_played:1,
            audio_skill_early_blocked:1,audio_skill_early:0,audio_skill_suppressed:0})
    }finally{director.dispose()}
})
it("mede assinaturas agrupadas uma vez e separa os bloqueios da cobertura",()=>{
    const {track,script,bus,scene}=browser()
    const stop=startAnalytics(true)!.observe({kind:"adventure"} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    for(const key of ["skill_played","skill_grouped","skill_dropped","skill_suppressed","skill_face"])
        scene.events.emit("audio-metric",key)
    vi.advanceTimersByTime(5000)
    stop()
    const summary=track.mock.calls.at(-1)![0].data
    expect(summary).toMatchObject({audio_skill_eligible:3,audio_skill_grouped:1,audio_skill_suppressed:1,
        audio_skill_samples:1,audio_skill_early:0,audio_skill_duplicate:0})
    expect(summary).not.toHaveProperty("audio_skill_face")
})
