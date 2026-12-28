import { it, expect, vi, afterEach } from "vitest"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
it("keeps the requested cursor when pausing a transition and smooths intensity separately",async()=>{
    const {ctx,context}=fixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    d.select("flight")
    await settle()
    context.currentTime=2
    d.select("king",true,{position:7,interrupted:vi.fn()})
    d.gamePause(true)
    d.gamePause(false)
    d.intensity(.61)
    await settle()
    expect(d.cursor("king")).toBe(7)
    expect(context.createGain.mock.results.at(-1)?.value.gain.setTargetAtTime).toHaveBeenCalledWith(.61,2,expect.any(Number))
    d.stop()
})
it("ignores stale scene disposal and cancels a superseded start",async()=>{
    const {ctx}=fixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    const old={close:vi.fn(),availability:vi.fn()}
    const current={close:vi.fn(),availability:vi.fn()}
    d.attach(old)
    d.attach(current)
    expect(old.close).toHaveBeenCalledOnce()
    const started=vi.fn()
    d.select("grimfight",true,{position:1,started})
    d.select("gathering",true,{position:2,started})
    d.detach(old)
    await settle()
    expect(started).toHaveBeenCalledOnce()
    expect(d.snapshot).toMatchObject({position:2,key:"gathering"})
    d.detach(current)
    expect(d.snapshot.key).toBeUndefined()
})
it("retries from the audible cursor after a later block fails",async()=>{
    const {ctx,context,fetch,sources}=fixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()))
    d.select("grimfight")
    await settle()
    const [at,offset,duration]=sources[1].start.mock.calls[0]
    context.currentTime=at
    fetch.mockImplementationOnce(async()=>{
        context.currentTime+=1.25
        throw Error("offline")
    })
    sources[0].onended?.()
    await settle()
    expect(d.snapshot.state).toContain("Falha")
    expect(d.snapshot.position).toBeCloseTo(at+1.25)
    context.currentTime+=60
    d.retry()
    await settle()
    expect(fetch.mock.calls[3][0]).toEqual(fetch.mock.calls[1][0])
    expect(sources[2].start).toHaveBeenCalledWith(context.currentTime,offset+1.25,duration-1.25)
    d.stop()
})
it("anticipates only the first compressed block and consumes it once",async()=>{
    const {ctx,context,fetch}=fixture()
    const d=new MusicDirector(new AudioMixer(ctx,ctx.destination,vi.fn()),vi.fn(),true)
    d.select("grimfight")
    await settle()
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(context.decodeAudioData).toHaveBeenCalledTimes(2)
    d.select("gathering")
    await settle()
    expect(fetch.mock.calls.filter(([url])=>url.includes("gathering-00"))).toHaveLength(1)
    d.stop()
})
it("cancels obsolete work, retries and resumes only the intended score",async()=>{
    const {ctx,context,fetch,sources}=fixture()
    const mixer=new AudioMixer(ctx,ctx.destination,vi.fn())
    const d=new MusicDirector(mixer)
    d.select("grimfight")
    d.select("gathering")
    d.select("gathering")
    await settle()
    expect(sources.length).toBe(2)
    expect(d.snapshot.key).toBe("gathering")
    context.currentTime=2
    d.pause(true)
    context.currentTime=22
    expect(d.snapshot.position).toBe(2)
    d.pause(false)
    await settle()
    expect(d.snapshot.position).toBe(2)
    fetch.mockRejectedValueOnce(Error())
    d.select("grimfight")
    await settle()
    expect(d.snapshot.state).toContain("Falha")
    d.retry()
    await settle()
    expect(d.snapshot.state).toBe("Tocando")
    d.stop()
    expect(sources.every(s=>s.stop.mock.calls.length===1)).toBe(true)
})
