import { it, expect, vi, afterEach } from "vitest"
import { MusicDirector } from "../../src/game/systems/Audio/MusicDirector"
import { AudioMixer } from "../../src/game/systems/Audio/AudioMixer"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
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
