import {EventEmitter} from "node:events"
import {afterEach,expect,it,vi} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"
import {ThemeMusicEntry} from "../../src/game/systems/Audio/ThemeMusicEntry"
import {music} from "../../src/game/systems/Audio/MusicCatalog"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();music.grove.distributable=false})
function setup(){
    vi.useFakeTimers()
    const track=vi.fn(async (_data:object)=>{})
    const script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()},referrer:""})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter(),events=new EventEmitter()
    const scene={events,appearance:{theme:"forgotten-forest"},game:{loop:{actualFps:51},isPaused:false},
        sys:{isActive:()=>true},arenaDebug:{active:false},isDebugSessionActive:()=>false}
    const stop=startAnalytics(true)!.observe({kind:"continue"},bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const entry=()=>ThemeMusicEntry.create("grove",(...args)=>events.emit("music-s24",...args))
    expect(entry()).toBeUndefined()
    music.grove.distributable=true
    return {entry,track,scene,stop}
}
it("associa confirmação à entrada anterior sem serializar a identidade ou somar a pausa",()=>{
    const {entry,track,stop}=setup()
    const e=entry()!
    e.begin()
    vi.advanceTimersByTime(50)
    e.pause()
    vi.advanceTimersByTime(60000)
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({name:"play_summary",data:{samples:12,music_s24_forest_explore_eligible:1}})
    e.begin()
    vi.advanceTimersByTime(13)
    e.start("grove")
    e.start("grove")
    e.error()
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_s24_forest_explore_matched:1,
        music_s24_forest_explore_transitions:1,music_s24_forest_explore_transition_ms:63,music_s24_forest_explore_interruptions:1}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("grove")
})
it("filtra debug, offline, DNT, janela descartada, excesso e divergência",()=>{
    const {entry,scene,stop,track}=setup()
    scene.arenaDebug.active=true
    entry()!.begin()
    scene.arenaDebug.active=false
    Object.assign(navigator,{doNotTrack:"1"})
    entry()!.begin()
    Object.assign(navigator,{doNotTrack:"0"})
    const lost=entry()!
    lost.begin()
    Object.assign(navigator,{onLine:false})
    entry()!.begin()
    window.dispatchEvent(new Event("pagehide"))
    Object.assign(navigator,{onLine:true})
    lost.start("grove")
    const wrong=entry()!
    wrong.begin()
    wrong.start("snow")
    wrong.error()
    const token={}
    scene.events.emit("music-s24","ice_boss","eligible",token,0)
    scene.events.emit("music-s24","ice_boss","matched",token,2147483650)
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_s24_forest_explore_eligible:1,
        music_s24_forest_explore_selection_failed:1,music_s24_overflow:3}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("forest_explore_matched")
})
