import { it, expect, vi, afterEach } from "vitest"
import { MusicPlayer } from "../../src/game/systems/Audio/MusicPlayer"
import { music } from "../../src/game/systems/Audio/MusicCatalog"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
it("ends a short resolution after just its opening block",async()=>{
    const {ctx,sources,fetch}=fixture()
    const end=vi.fn()
    const player=new MusicPlayer("grimfight",ctx,ctx.destination,vi.fn(),vi.fn(),end,false,undefined,undefined,true)
    player.start()
    await settle()
    expect(fetch).toHaveBeenCalledOnce()
    sources[0].onended?.()
    expect(end).toHaveBeenCalledOnce()
    player.dispose()
})
it.each(["grimfight","flight","king"] as const)("keeps the %s loop gapless on first pass and return at 4 Mbit/s",async key=>{
    const {ctx,context,sources,fetch}=fixture()
    const read=fetch.getMockImplementation()!
    fetch.mockImplementation(async url=>{
        const response=await read(url)
        context.currentTime+=.15+(await response.arrayBuffer()).byteLength*8/4_000_000
        return response
    })
    const interrupted=vi.fn()
    const p=new MusicPlayer(key,ctx,ctx.destination,vi.fn(),vi.fn(),vi.fn(),true,interrupted)
    p.start()
    await settle()
    let expected=sources[0].start.mock.calls[0][0]
    for(let i=0;i<music[key].chunks.length+2;i++){
        const [at,,duration]=sources[i].start.mock.calls[0]
        expect(at).toBeCloseTo(expected,7)
        expected=at+duration
        context.currentTime=expected
        sources[i].onended?.()
        await settle()
    }
    expect(interrupted).not.toHaveBeenCalled()
    p.dispose()
})
it("ignores an unfinished return after loop is disabled",async()=>{
    const {ctx,context,sources,fetch}=fixture()
    const end=vi.fn(),fail=vi.fn()
    const p=new MusicPlayer("gathering",ctx,ctx.destination,vi.fn(),fail,end,false)
    const track=music.gathering
    p.start(track.chunks.at(-1)!.start/track.rate)
    await settle()
    const read=fetch.getMockImplementation()!
    let release!:()=>void
    const pending=new Promise<void>(resolve=>{release=resolve})
    fetch.mockImplementationOnce(async url=>{await pending;return read(url)})
    p.repeat=true
    expect(fetch).toHaveBeenCalledTimes(2)
    p.repeat=false
    release()
    await settle()
    expect(sources).toHaveLength(1)
    context.currentTime=sources[0].start.mock.calls[0][2]
    sources[0].onended?.()
    expect(end).toHaveBeenCalledOnce()
    expect(fail).not.toHaveBeenCalled()
    p.dispose()
})
it.each([true,false])("reconciles loop=%s while the final block is playing",async enabled=>{
    const {ctx,context,sources}=fixture()
    const end=vi.fn()
    const p=new MusicPlayer("gathering",ctx,ctx.destination,vi.fn(),vi.fn(),end,!enabled)
    const track=music.gathering
    p.start(track.chunks.at(-2)!.start/track.rate)
    await settle()
    const [at,,duration]=sources[1].start.mock.calls[0]
    context.currentTime=at
    sources[0].onended?.()
    await settle()
    context.currentTime+=duration/2
    p.repeat=enabled
    await settle()
    expect(sources[2].start.mock.calls[0][0]).toBeCloseTo(at+duration)
    expect(sources[2].stop).toHaveBeenCalledTimes(enabled?0:1)
    context.currentTime=at+duration
    sources[1].onended?.()
    await settle()
    expect(end).toHaveBeenCalledTimes(enabled?0:1)
    expect(sources).toHaveLength(enabled?4:3)
    p.dispose()
})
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
