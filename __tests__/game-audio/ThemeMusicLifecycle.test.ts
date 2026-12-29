import {it,expect,vi,afterEach} from "vitest"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {MusicLoader} from "../../src/game/systems/Audio/MusicLoader"
import {music} from "../../src/game/systems/Audio/MusicCatalog"
import {fixture,thematicFixture,settle} from "./musicFixture"

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();adventureCatalog.clear()})
it("troca de região silenciada descarta a decodificação pendente e só retoma o gelo",async()=>{
    const {player,load,sources}=thematicFixture()
    let finish!:()=>void
    load.mockImplementationOnce(()=>new Promise(resolve=>{
        finish=()=>resolve({buffer:{} as AudioBuffer,offset:0})
    }))
    player.select("grove")
    const signal=load.mock.calls[0][1]
    player.pause(true,true)
    player.select("snow")
    finish()
    await settle()
    expect(signal.aborted).toBe(true)
    expect(sources).toHaveLength(0)
    player.pause(false,true)
    await settle()
    expect(player.sounding("snow")).toBe(true)
    expect(sources).toHaveLength(2)
    player.disconnect()
    expect(sources.every(s=>s.stop.mock.calls.length && !s.onended)).toBe(true)
})
it("não consulta a rede quando faltam arquivos privados",async()=>{
    const {ctx,fetch}=fixture()
    await expect(new MusicLoader(ctx).load(music.grove.chunks[0],new AbortController().signal)).rejects.toThrow("cache")
    expect(fetch).not.toHaveBeenCalled()
})
it.each(["load","decode","cache"])("recupera %s uma vez e cancela a tentativa vencida",async error=>{
    vi.useFakeTimers()
    const {load,player,context}=thematicFixture()
    const failed=vi.fn()
    load.mockRejectedValueOnce(Error(error))
    player.select("wrath",true,{position:2,failed,recover:true})
    await settle()
    expect(failed).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1100)
    expect(player.cursor("wrath")).toBe(2)
    context.currentTime=1
    player.pause(true,true)
    context.currentTime=40
    player.pause(false,true)
    await settle()
    expect(player.cursor("wrath")).toBe(3)
    load.mockRejectedValueOnce(Error(error))
    player.select("grove",true,{position:0,recover:true})
    await settle()
    player.stop()
    expect(vi.getTimerCount()).toBe(0)
})
it("abaixa e restaura o canal musical diante de um alerta",()=>{
    const {mixer}=thematicFixture()
    const ramp=vi.mocked(mixer.musicInput.gain.setTargetAtTime)
    const prefs={master:100,combat:100,interface:100,ambient:100,music:100,muteBlur:true,muted:false}
    mixer.apply(prefs)
    const original=ramp.mock.calls.at(-1)![0]
    mixer.voices.add({key:"arrowHit",channel:"combat",file:"",priority:1,preview:false,stop:vi.fn()})
    mixer.apply(prefs)
    const lower=ramp.mock.calls.at(-1)![0]
    mixer.voices.clear()
    mixer.apply(prefs)
    expect(lower).toBeLessThan(ramp.mock.calls.at(-1)![0])
    expect(original).toBe(ramp.mock.calls.at(-1)![0])
})
