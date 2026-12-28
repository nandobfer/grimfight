import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
import { startAnalytics } from "../../src/platform/analytics"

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

it("habilidades: agrega apenas contadores fechados, satura e não republica no fim",()=>{
    const {script,scene,bus,track}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const send=(k:string,n=1)=>scene.events.emit("audio-metric",`poison_${k}`,n)
    send("eligible",2)
    send("played")
    send("grouped",65538)
    send("secret")
    vi.advanceTimersByTime(55000)
    expect(track).toHaveBeenCalledTimes(2)
    scene.game.isPaused=true
    send("played")
    vi.advanceTimersByTime(5000)
    scene.game.isPaused=false
    vi.advanceTimersByTime(5000)
    stop()
    expect(track).toHaveBeenCalledTimes(3)
    expect(track.mock.calls[2][0]).toMatchObject({name:"play_summary",data:{samples:12,audio_poison_eligible:2,
        audio_poison_played:1,audio_poison_grouped:65535,audioOverflow:3,audio_poison_samples:1,audio_poison_fps:"30-49"}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("secret")
})

it("fecha uma janela parcial excluindo DNT, offline e debug",()=>{
    const {script,scene,bus,track}=browser()
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const attempt=()=>scene.events.emit("audio-metric","poison_eligible")
    Object.assign(navigator,{doNotTrack:"1"})
    attempt()
    Object.assign(navigator,{doNotTrack:"0",onLine:false})
    attempt()
    Object.assign(navigator,{onLine:true})
    scene.arenaDebug.active=true
    attempt()
    scene.arenaDebug.active=false
    attempt()
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{audio_poison_eligible:1,audio_poison_fps:"unknown"}})
})

