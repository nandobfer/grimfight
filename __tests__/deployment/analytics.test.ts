import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
import { startAnalytics } from "../../src/platform/analytics"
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

it("agrega áudio por sessão sem enviar eventos individuais, prévias ou texto livre",()=>{
    const { track, script, bus, scene } = browser()
    const stop = startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    const audioDirector={debug:false,mixer:{ctx:{state:"running"}}}
    bus.emit("game-ready",{...scene,audioDirector})
    vi.advanceTimersByTime(40)
    scene.events.emit("audio-metric","played")
    scene.events.emit("audio-metric","private")
    scene.events.emit("audio-metric","trade_gestures")
    scene.events.emit("audio-metric","trade_accepted")
    scene.events.emit("audio-metric","trade_confirmed")
    scene.events.emit("audio-metric","requests")
    audioDirector.debug=true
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
        audio_trade_gestures:1,audio_trade_accepted:1,audio_trade_confirmed:1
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
