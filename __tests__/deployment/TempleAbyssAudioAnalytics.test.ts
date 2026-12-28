import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it("templo-abismo: agrega por tema, filtra debug e DNT, satura e fecha janela parcial",()=>{
    vi.useFakeTimers()
    const track=vi.fn(async (_payload:{name?:string})=>{})
    const script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()}})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/?seed=private"))
    const bus=new EventEmitter()
    const scene={appearance:{theme:"celestial-temple"},game:{loop:{actualFps:56},isPaused:false},sys:{isActive:()=>true},
        events:new EventEmitter(),arenaDebug:{active:false},isDebugSessionActive:()=>false}
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const send=(k:string,n=1)=>scene.events.emit("audio-metric",k,n)
    send("temple_entries")
    send("temple_load_ms",65537)
    send("temple_announcement_private")
    send("temple_timely")
    scene.arenaDebug.active=true
    send("temple_timely")
    scene.arenaDebug.active=false
    Object.assign(navigator,{doNotTrack:"1"})
    send("temple_timely")
    scene.game.loop.actualFps=5
    vi.advanceTimersByTime(20000)
    Object.assign(navigator,{doNotTrack:"0"})
    scene.game.loop.actualFps=56
    vi.advanceTimersByTime(55000)
    expect(track.mock.calls.some(([p])=>p.name==="play_summary")).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{audio_temple_entries:1,
        samples:12,audio_temple_samples:12,audio_temple_fps:"50-59",audio_temple_load_ms:65535,audio_temple_overflow:2,audio_temple_timely:1}})
    scene.appearance.theme="abyssal-void"
    send("abyss_missed")
    vi.advanceTimersByTime(5000)
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{audio_abyss_samples:1,audio_abyss_missed:1}})
    expect(JSON.stringify(track.mock.calls.at(-1))).not.toContain("temple")
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/private|dungeon/)
})
