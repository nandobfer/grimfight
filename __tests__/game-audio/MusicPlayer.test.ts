import { it, expect, vi, afterEach } from "vitest"
import { MusicPlayer } from "../../src/game/systems/Audio/MusicPlayer"
import { music } from "../../src/game/systems/Audio/MusicCatalog"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
it("compensates a decoder that exposes complete MPEG frames",async()=>{
    const {ctx,context,sources}=fixture()
    const block=music.grimfight.chunks[0]
    const raw=Math.ceil((block.frames+2*block.pad+1105)/1152)*1152
    context.decodeAudioData.mockResolvedValueOnce({duration:raw/44100})
    const p=new MusicPlayer("grimfight",ctx,ctx.destination,vi.fn(),vi.fn(),vi.fn())
    p.start()
    await settle()
    expect(sources[0].start.mock.calls[0][1]).toBeCloseTo((block.pad+1105)/44100,6)
    p.dispose()
})
it("schedules one block ahead, skips handles, loops past the introduction and releases", async()=>{
    const {ctx,context,sources,fetch}=fixture()
    const started=vi.fn(),failed=vi.fn()
    const p=new MusicPlayer("grimfight",ctx,ctx.destination,started,failed,vi.fn())
    p.start()
    await settle()
    expect(fetch).toHaveBeenCalledTimes(2)
    const track=music.grimfight
    for(const [i,block] of track.chunks.entries()){
        const [at,offset,length]=sources[i].start.mock.calls[0]
        expect(at).toBeCloseTo(block.start/track.rate)
        expect(offset).toBeCloseTo(block.pad/track.rate)
        expect(length).toBeCloseTo(block.frames/track.rate)
        context.currentTime=at+length
        sources[i].onended?.()
        await settle()
    }
    expect(fetch.mock.calls[track.chunks.length][0]).toContain(track.chunks.find(b=>b.start===track.loop)!.file)
    expect(started).toHaveBeenCalledTimes(1)
    expect(failed).not.toHaveBeenCalled()
    p.dispose()
    expect(sources.at(-1)?.stop).toHaveBeenCalled()
})
