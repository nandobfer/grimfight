import {EventEmitter} from "node:events"
import {afterEach,it,expect,vi} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it("agrega gelo e mata com teto, filtros e janela parcial",()=>{
    vi.useFakeTimers()
    const script={dataset:{},onload:undefined as undefined|(()=>void)}
    const track=vi.fn(async (_payload:object)=>{})
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()},referrer:""})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter()
    const scene={events:new EventEmitter(),game:{loop:{actualFps:48},isPaused:false},sys:{isActive:()=>true},
        isDebugSessionActive:()=>false,appearance:{theme:"frozen-cathedral"}}
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const send=(key:string,n=1)=>scene.events.emit("audio-metric",key,n)
    send("ice_entries")
    send("ice_active")
    send("ice_ms",65540)
    send("wood_secret")
    scene.game.isPaused=true
    send("ice_entries")
    scene.game.isPaused=false
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{audio_ice_entries:1,
        audio_ice_active:1,audio_ice_ms:65535,audioOverflow:5,audio_ice_samples:12,audio_ice_fps:"30-49"}})
    send("wood_announced")
    scene.game.isPaused=true
    scene.sys.isActive=()=>false
    send("wood_announced")
    send("ice_exits")
    send("ice_residual",2)
    Object.assign(document,{hasFocus:()=>false})
    send("ice_exits")
    Object.assign(document,{hasFocus:()=>true})
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{audio_wood_announced:1,audio_wood_fps:"unknown",
        audio_ice_exits:1,audio_ice_residual:2}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("secret")
})
