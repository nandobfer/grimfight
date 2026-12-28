import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
function observe(){
    vi.useFakeTimers()
    const track=vi.fn(),script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()}})
    const nav={onLine:true,doNotTrack:"0"}
    vi.stubGlobal("navigator",nav)
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter(),events=new EventEmitter()
    let debug=true
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    const game={loop:{actualFps:55},isPaused:false}
    bus.emit("game-ready",{events,game,sys:{isActive:()=>true},isDebugSessionActive:()=>debug})
    const metric=(k:string,count=1)=>events.emit("audio-metric",`synergy_${k}`,count)
    metric("played",20)
    debug=false
    return {nav,game,events,track,stop,metric}
}
it("pagehide persistido publica a rejeição pendente mesmo sem retomada",()=>{
    const {events,track,stop}=observe()
    events.emit("audio-metric","synergy_dropped",1,{})
    window.dispatchEvent(Object.assign(new Event("pagehide"),{persisted:true}))
    expect(track).toHaveBeenLastCalledWith(expect.objectContaining({
        name:"play_summary",
        data:expect.objectContaining({audio_synergy_eligible:1,audio_synergy_dropped:1,audio_synergy_played:0}),
    }))
    stop()
    expect(track.mock.calls.filter(([event])=>event.name==="play_summary")).toHaveLength(1)
})
it.each([true,false])("consolida uma confirmação na virada da 12ª amostra (tocou: %s)",played=>{
    const {events,track,stop}=observe()
    const confirmation={private:"local"}
    vi.advanceTimersByTime(59999)
    events.emit("audio-metric","synergy_dropped",1,confirmation)
    vi.advanceTimersByTime(2)
    expect(track.mock.calls[2][0].data).toMatchObject({audio_synergy_eligible:0,audio_synergy_dropped:0})
    if(played)events.emit("audio-metric","synergy_played",1,confirmation)
    if(played)vi.advanceTimersByTime(60000)
    stop()
    const summaries=track.mock.calls.slice(2).map(([event])=>event.data)
    expect(summaries).toHaveLength(2)
    expect(summaries.reduce((sum,data)=>sum+data.audio_synergy_eligible,0)).toBe(1)
    expect(summaries[1]).toMatchObject({audio_synergy_played:Number(played),audio_synergy_dropped:Number(!played)})
    expect(JSON.stringify(summaries)).not.toContain("private")
})
it("contabiliza desfechos, máximo, exclusões e janela parcial",()=>{
    const {nav,game,events,track,stop,metric}=observe()
    nav.onLine=false
    metric("played",20)
    nav.onLine=true
    nav.doNotTrack="1"
    metric("played",20)
    nav.doNotTrack="0"
    game.isPaused=true
    metric("played",20)
    game.isPaused=false
    const confirmation={private:"local"}
    events.emit("audio-metric","synergy_dropped",1,confirmation)
    events.emit("audio-metric","synergy_dropped",1,{})
    events.emit("audio-metric","synergy_played",1,confirmation)
    metric("peak",3);metric("peak",2)
    metric("recompute");metric("private")
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls[2][0].data).toMatchObject({audio_synergy_eligible:2,audio_synergy_played:1,
        audio_synergy_dropped:1,audio_synergy_peak:3,audio_synergy_duplicate:0,audio_synergy_recompute:1,
        audio_synergy_samples:1,audio_synergy_fps:"50-59"})
    metric("played",65537)
    stop()
    expect(track.mock.calls[3][0].data).toMatchObject({audio_synergy_eligible:65535,audio_synergy_overflow:2})
    expect(JSON.stringify(track.mock.calls)).not.toContain("private")
})
