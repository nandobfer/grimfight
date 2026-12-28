import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it("resume assinaturas e canais por janela, exclui debug e limita excedentes",()=>{
    vi.useFakeTimers()
    const track=vi.fn(),script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()}})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter(),events=new EventEmitter()
    let debug=true
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",{events,game:{loop:{actualFps:55}},sys:{isActive:()=>true},isDebugSessionActive:()=>debug})
    const metric=(k:string,count=1)=>events.emit("audio-metric",`skill_fire_${k}`,count)
    metric("played",20)
    debug=false
    metric("played")
    metric("dropped")
    metric("channels")
    metric("private")
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls[2][0].data).toMatchObject({audio_skill_fire_eligible:2,audio_skill_fire_played:1,
        audio_skill_fire_dropped:1,audio_skill_fire_channels:1,audio_skill_fire_residual:0,
        audio_skill_fire_samples:1,audio_skill_fire_fps:"50-59"})
    metric("played",65537)
    stop()
    expect(track.mock.calls[3][0].data).toMatchObject({audio_skill_fire_eligible:65535,audioOverflow:2})
    expect(JSON.stringify(track.mock.calls)).not.toContain("private")
})
