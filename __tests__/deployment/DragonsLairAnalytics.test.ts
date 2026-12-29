import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"
import {WarningSample} from "../../src/game/systems/Audio/InfernoNecropolisMetrics"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
it("agrega por tema, fecha aviso uma vez, limita excedente e ignora DNT, debug e offline",()=>{
    vi.useFakeTimers()
    const track=vi.fn(async (_data:object)=>{})
    const script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()},referrer:""})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter(),events=new EventEmitter()
    const scene={events,appearance:{theme:"dragons-lair"},game:{loop:{actualFps:51},isPaused:false},
        sys:{isActive:()=>true},arenaDebug:{active:false},isDebugSessionActive:()=>false}
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const send=(key:string,n=1)=>events.emit("audio-metric",key,n)
    const warning=new WarningSample("covil",send)
    send("covil_entries")
    send("covil_ms",183)
    send("covil_loads")
    send("covil_timely",65536)
    send("covil_secret")
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{audio_covil_eligible:65535,
        audio_covil_timely:65535,audioOverflow:1,audio_covil_samples:12,audio_covil_fps:"50-59",audio_covil_ms:183}})
    warning.finish();warning.finish(true)
    Object.assign(navigator,{onLine:false});send("covil_entries")
    Object.assign(navigator,{onLine:true,doNotTrack:"1"});send("covil_entries")
    Object.assign(navigator,{doNotTrack:"0"})
    scene.arenaDebug.active=true;send("covil_entries")
    scene.arenaDebug.active=false;send("covil_entries")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{audio_covil_eligible:1,audio_covil_missed:1,audio_covil_entries:1}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("secret")
})
