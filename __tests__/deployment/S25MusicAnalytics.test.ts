import {EventEmitter} from "node:events"
import {it,expect,vi,afterEach} from "vitest"
import {startAnalytics} from "../../src/platform/analytics"
import {ThematicMusicMetrics} from "../../src/game/systems/Audio/ThematicMusicMetrics"
import {music} from "../../src/game/systems/Audio/MusicCatalog"
import type {Launch} from "../../src/game/systems/Adventure/AdventureTypes"

afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
function setup(kind:"tower"|"adventure"){
    vi.useFakeTimers()
    const track=vi.fn(async(_payload:object)=>{})
    const script={dataset:{},onload:undefined as undefined|(()=>void)}
    vi.stubGlobal("window",Object.assign(new EventTarget(),{umami:{track},setInterval,clearInterval}))
    vi.stubGlobal("document",{createElement:()=>script,head:{appendChild:vi.fn()}})
    vi.stubGlobal("navigator",{onLine:true})
    vi.stubGlobal("location",new URL("https://grimfight.com.br/"))
    const bus=new EventEmitter()
    const events=new EventEmitter()
    const scene={events,game:{loop:{actualFps:60}},sys:{isActive:()=>true},arenaDebug:{active:false},isDebugSessionActive:()=>false}
    const stop=startAnalytics(true)!.observe({kind} as Launch,bus)
    script.onload!()
    bus.emit("game-ready",scene)
    const send=(event:string,c="necropolis_region")=>events.emit("music-s25",event,c)
    return {track,events,scene,stop,send}
}
it.each(["tower","adventure"] as const)("liquida uma entrada entre janelas, falha e lacuna em %s",kind=>{
    const {track,send,events,stop}=setup(kind)
    vi.advanceTimersByTime(59900)
    send("enter")
    vi.advanceTimersByTime(150)
    send("start")
    send("start")
    send("gap")
    send("exit")
    send("enter","abyss_boss")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{
        music_s25_eligible:2,music_s25_matched:1,music_s25_selection_failure:1,
        music_s25_transition_ms:150,music_s25_transitions:1,music_s25_interruptions:1,
        music_s25_abyss_boss_selection_failure:1,music_s25_necropolis_region_matched:1
    }})
    expect(events.listenerCount("music-s25")).toBe(0)
})
it("ignora debug, offline, DNT e categoria livre",()=>{
    const {scene,track,send,stop}=setup("tower")
    scene.arenaDebug.active=true
    send("enter")
    scene.arenaDebug.active=false
    send("start")
    send("enter")
    send("cancel")
    vi.stubGlobal("navigator",{onLine:false})
    send("enter")
    vi.stubGlobal("navigator",{onLine:true,doNotTrack:"1"})
    send("enter")
    vi.stubGlobal("navigator",{onLine:true})
    send("enter","segredo")
    send("start","segredo")
    stop()
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/music_s25|segredo/)
})
it("descarta excesso sem vazar dados da entrada",()=>{
    const {send,stop,track}=setup("adventure")
    send("enter")
    vi.spyOn(performance,"now").mockReturnValueOnce(2147483648)
    send("start")
    stop()
    expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{music_s25_overflow:1}})
    expect(JSON.stringify(track.mock.calls)).not.toContain("music_s25_transitions")
})

it("só vincula o início da gravação autorizada prevista, uma vez por período",()=>{
    const report=vi.fn()
    const m=new ThematicMusicMetrics(report)
    m.boss("lich",true)
    m.start("nightLord")
    expect(report).not.toHaveBeenCalled()
    const previous=music.nightLord.distributable
    try{
        music.nightLord.distributable=true
        m.boss("lich",false)
        m.boss("lich",true)
        m.start("awakening")
        expect(report.mock.calls).toEqual([["enter","necropolis_boss"]])
        m.start("nightLord")
        m.suspend()
        m.boss("lich",true)
        m.start("nightLord")
        m.exit()
        expect(report.mock.calls.map(([event])=>event)).toEqual(["enter","start","exit"])
    } finally { music.nightLord.distributable=previous }
})

it.each(["cancel","start","exit"])("conserva lacunas pendentes até %s na próxima janela",event=>{
    const {send,stop,track}=setup("adventure")
    send("enter")
    send("gap")
    vi.advanceTimersByTime(60000)
    expect(JSON.stringify(track.mock.calls)).not.toContain("music_s25")
    send("gap")
    send(event)
    stop()
    if(event==="cancel") expect(JSON.stringify(track.mock.calls)).not.toContain("music_s25")
    else expect(track.mock.calls.at(-1)?.[0]).toMatchObject({data:{
        music_s25_eligible:1,music_s25_interruptions:2,music_s25_necropolis_region_interruptions:2,
        [event==="start"?"music_s25_matched":"music_s25_selection_failure"]:1
    }})
})
