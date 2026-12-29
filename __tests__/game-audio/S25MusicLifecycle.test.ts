import {afterEach,it,expect,vi} from "vitest"
import {fixture,regionalFixture,settle} from "./musicFixture"
import {MusicDirector} from "../../src/game/systems/Audio/MusicDirector"
import {MusicLoader} from "../../src/game/systems/Audio/MusicLoader"
import {adventureCatalog} from "../../src/game/systems/Audio/AdventureMusicCatalog"
import {music} from "../../src/game/systems/Audio/MusicCatalog"
import {AudioMixer,type Voice} from "../../src/game/systems/Audio/AudioMixer"
import {defaults} from "../../src/game/systems/Audio/AudioSettings"

afterEach(()=>{
    adventureCatalog.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
})

it("rejeita bloco local adulterado mesmo com tamanho correto sem acessar rede",async()=>{
    const {ctx,fetch,context}=fixture()
    vi.stubGlobal("crypto",{subtle:{digest:async()=>new ArrayBuffer(32)}})
    const files=music.drowned.chunks.map(b=>new File([new Uint8Array(b.bytes)],b.file.slice(6)))
    expect(await adventureCatalog.audition(files,new AbortController().signal)).toBe(false)
    expect(adventureCatalog.available("drowned")).toBe(false)
    expect(adventureCatalog.attach(files)).toBe(true)
    await expect(new MusicLoader(ctx).load(music.drowned.chunks[0],new AbortController().signal)).rejects.toThrow("cache")
    expect(context.decodeAudioData).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
})

it("cancela entrada atrasada, recupera a vigente e limpa fontes e timers",async()=>{
    vi.useFakeTimers()
    const {ctx,context,sources}=regionalFixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const load=vi.mocked(MusicLoader.prototype.load)
    let finish!:()=>void
    load.mockImplementationOnce((_,signal)=>new Promise(resolve=>{
        finish=()=>{
            expect(signal.aborted).toBe(true)
            resolve({buffer:{} as AudioBuffer,offset:0})
        }
    })).mockRejectedValueOnce(Error("503"))
    const gap=vi.fn()
    d.select("sepulchre",true,{position:0})
    d.select("drowned",true,{position:0,gap})
    finish()
    await settle()
    expect(gap).toHaveBeenCalledOnce()
    expect(sources).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(1500)
    expect(d.sounding("drowned")).toBe(true)
    context.currentTime=2
    d.pause(true,true)
    context.currentTime=12
    d.pause(false,true)
    await settle()
    expect(d.cursor("drowned")).toBe(2)
    d.disconnect()
    expect(sources.every(s=>s.stop.mock.calls.length)).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
})

it("aviso prioritário atenua e restaura o ganho de música sem parar o chefe",async()=>{
    const {ctx}=regionalFixture()
    ctx.createStereoPanner=vi.fn(()=>({pan:{},connect:vi.fn(),disconnect:vi.fn()} as unknown as StereoPannerNode))
    const mixer=new AudioMixer(ctx,ctx.destination,vi.fn())
    mixer.apply(defaults)
    const d=new MusicDirector(mixer)
    d.select("nightLord")
    await settle()
    const voice:Voice={key:"slash",file:"",channel:"combat",priority:1,preview:false,stop:vi.fn()}
    const gain=vi.mocked(mixer.musicInput.gain.setTargetAtTime)
    const base=gain.mock.calls.at(-1)![0]
    mixer.start(voice,{} as AudioBuffer,0,1,0)
    expect(gain.mock.calls.at(-1)![0]).toBeLessThan(base)
    voice.stop()
    expect(gain.mock.calls.at(-1)![0]).toBe(base)
    expect(d.sounding("nightLord")).toBe(true)
    d.disconnect()
})
