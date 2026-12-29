import {afterEach,expect,it,vi} from "vitest"
import {session} from "./s26Fixture"
import {settle} from "./musicFixture"
import {music} from "../../src/game/systems/Audio/MusicCatalog"
import {ThemeTransition} from "../../src/game/systems/Audio/ThemeTransition"
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers()})
it("repete automaticamente na Torre e cancela a retentativa ao sair",async()=>{
    vi.useFakeTimers()
    const {player,fetch}=session()
    const started=vi.fn()
    fetch.mockResolvedValueOnce({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})
    player.select("angel",true,{position:0,started})
    await settle()
    await vi.advanceTimersByTimeAsync(1500)
    expect(started).toHaveBeenCalledOnce()
    fetch.mockRejectedValueOnce(Error("load"))
    player.select("lord",true,{position:0,started})
    await settle()
    player.stop()
    await vi.advanceTimersByTimeAsync(3000)
    expect(started).toHaveBeenCalledOnce()
    expect(player.snapshot.key).toBeUndefined()
})
it("recupera uma transição falha, exclui a pausa e ignora a resposta cancelada",async()=>{
    vi.useFakeTimers()
    const {player,fetch,context}=session()
    const report=player.reportTheme=vi.fn()
    player.select("depths",true,{position:0})
    await settle()
    expect(report).not.toHaveBeenCalled()
    const previous=music.wrath.distributable
    try{
        music.wrath.distributable=true
        fetch.mockResolvedValueOnce({ok:false,arrayBuffer:async()=>new ArrayBuffer(0)})
        player.select("wrath",true,{position:0,transition:ThemeTransition.create("wrath",report)})
        await settle()
        expect(player.playing("depths")).toBe(false)
        await vi.advanceTimersByTimeAsync(300)
        player.gamePause(true)
        await vi.advanceTimersByTimeAsync(5000)
        player.gamePause(false)
        player.retry()
        await settle()
        expect(player.sounding("wrath")).toBe(true)
        expect(report.mock.calls.map(c=>c[1])).toEqual(["eligible","selection_failed","matched"])
        expect(report.mock.calls.at(-1)![3]).toBe(300)
        let finish!:()=>void
        context.decodeAudioData.mockImplementationOnce(()=>new Promise(resolve=>{finish=()=>resolve({duration:4})}))
        player.select("angel",true,{position:0})
        await settle()
        player.select("lord",true,{position:0})
        await settle()
        finish()
        await settle()
        expect(player.sounding("lord")).toBe(true)
        player.stop()
    }finally{music.wrath.distributable=previous}
})
