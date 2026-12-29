import { expect, it, vi, afterEach } from "vitest"
import { runtimePaths } from "../../vite/pwaInventory.mjs"
import { music,s25,themeTracks } from "../../src/game/systems/Audio/MusicCatalog"
import themes from "../../src/game/systems/Audio/S26Blocks.json"

it("mantém todos os blocos privados S26 fora do pacote",()=>{
    const paths=runtimePaths("s26")
    for(const track of Object.values(themes))for(const b of track.chunks)
        expect(paths.has(`assets/${b.file}?v=s26`)).toBe(false)
})

it("exclui os blocos privados S25 do inventário versionado",()=>{
    const paths=runtimePaths("s25")
    for(const key of s25) for(const b of music[key].chunks)
        expect(paths.has(`assets/${b.file}?v=s25`)).toBe(false)
})

it("exclui todos os blocos privados da S24 do inventário compartilhado",()=>{
    const paths=runtimePaths("s24")
    for(const key of themeTracks) for(const block of music[key].chunks)
        expect(paths.has(`assets/${block.file}?v=s24`)).toBe(false)
})

it("inclui somente blocos S23 autorizados",()=>{
    const paths=runtimePaths("s23")
    for(const key of ["king","flight","steps"] as const)
        for(const block of music[key].chunks)
            expect(paths.has(`assets/${block.file}?v=s23`)).toBe(key!=="steps")
})
import { readPwa, startPwa, musicPackage, observeMusicPackage } from "../../src/pwa/PwaRegistration"

afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()})
it("separates worker progress by publication and package",async()=>{
    vi.stubEnv("PROD",true)
    vi.stubGlobal("__ASSET_VERSION__","v1")
    const sw=Object.assign(new EventTarget(),{register:vi.fn(),ready:Promise.resolve({})})
    const active={postMessage:vi.fn()}
    sw.register.mockResolvedValue(Object.assign(new EventTarget(),{active}))
    vi.stubGlobal("navigator",{serviceWorker:sw})
    vi.stubGlobal("caches",{})
    vi.stubGlobal("window",Object.assign(new EventTarget(),{isSecureContext:true,caches:{}}))
    vi.stubGlobal("location",{pathname:"/"})
    vi.stubGlobal("document",new EventTarget())
    vi.stubGlobal("matchMedia",()=>new EventTarget())
    startPwa()
    await new Promise(resolve=>setImmediate(resolve))
    musicPackage("download")
    expect(active.postMessage).toHaveBeenCalledWith({kind:"grim-music",action:"download",version:"v1"})
    const message=(version:string,state:string,owner=false)=>sw.dispatchEvent(Object.assign(new Event("message"),{
        source:active,data:{kind:"grim-music",state,done:2,total:10,version,owner}
    }))
    const metric=vi.fn()
    const off=observeMusicPackage(metric)
    message("v1","quota")
    expect(readPwa().music?.state).toBe("quota")
    expect(metric).not.toHaveBeenCalled()
    message("v1","quota",true)
    expect(metric).toHaveBeenCalledOnce()
    off()
    message("v1","paused")
    message("v2","ready")
    expect(readPwa().music).toMatchObject({state:"paused",done:2,total:10})
    message("v1","ready")
    sw.dispatchEvent(Object.assign(new Event("message"),{source:{},data:{kind:"grim-music-evicted"}}))
    expect(active.postMessage).toHaveBeenLastCalledWith({kind:"grim-music",action:"evicted",version:"v1"})
    message("v1","ready")
    expect(readPwa().music).toMatchObject({state:"idle",done:0})
    sw.dispatchEvent(Object.assign(new Event("message"),{
        source:active,data:{kind:"grim-music",state:"idle",done:0,total:10,version:"v1",rechecked:true}
    }))
    message("v1","loading")
    expect(readPwa().music?.state).toBe("loading")
    expect(readPwa().status).toBe("checking")
    window.dispatchEvent(new Event("pagehide"))
})
