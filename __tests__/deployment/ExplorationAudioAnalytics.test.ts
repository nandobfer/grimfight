import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"
import {ExplorationAudioMetrics} from "../../src/game/systems/Audio/ExplorationAudioMetrics"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it("limita agregados, rejeita atrasos inválidos e limpa a janela",()=>{
    const metrics=new ExplorationAudioMetrics()
    metrics.add("explore_played",NaN)
    metrics.add("explore_played",2147483647)
    metrics.add("explore_played",1)
    expect(metrics.flush()).toMatchObject({audio_explore_played:1,audio_explore_overflow:1})
    expect(metrics.flush()).toEqual({})
})
it.each(["adventure","continue"])("agrega somente exploração elegível: %s",kind=>{
    vi.useFakeTimers()
    const track=vi.fn(),script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()}})
    const nav={onLine:true,doNotTrack:"0"}
    vi.stubGlobal("navigator",nav)
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter(),events=new EventEmitter()
    let debug=true
    const stop=startAnalytics(true)!.observe({kind} as never,bus)
    script.onload!()
    bus.emit("game-ready",{events,game:{loop:{actualFps:55},isPaused:false},sys:{isActive:()=>true},isDebugSessionActive:()=>debug})
    const play=()=>events.emit("audio-metric","explore_played",12)
    play()
    debug=false
    nav.onLine=false
    play()
    nav.onLine=true
    nav.doNotTrack="1"
    play()
    nav.doNotTrack="0"
    bus.emit("adventure-view",{phase:"paused"})
    play()
    bus.emit("adventure-view",{phase:"playing"})
    for(const k of ["grouped","duplicate","dropped","private"])events.emit("audio-metric","explore_"+k,1)
    for(let i=0;i<12;i++){play();vi.advanceTimersByTime(5000)}
    stop()
    const summaries=track.mock.calls.map(([e])=>e).filter(e=>e.name==="play_summary")
    expect(summaries).toHaveLength(1)
    const data=summaries[0].data
    expect(data.audio_explore_private).toBeUndefined()
    if(kind==="continue")expect(data.audio_explore_confirmed).toBeUndefined()
    else expect(data).toMatchObject({audio_explore_confirmed:14,audio_explore_played:12,audio_explore_ms:144,
        audio_explore_timed:12,audio_explore_duplicate:1,audio_explore_grouped:1,audio_explore_dropped:1,
        audio_explore_samples:12,audio_explore_fps:"50-59"})
})
