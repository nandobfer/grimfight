import { it, expect, vi, afterEach } from "vitest"
import { AudioSession } from "../../src/game/systems/Audio/AudioSession"
import { NavigationAudio } from "../../src/game/systems/Audio/NavigationAudio"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
it("plays on the navigation mixer through launch and return, without a second context",async()=>{
    const {context,ctx,fetch}=fixture()
    vi.stubGlobal("window",new EventTarget())
    vi.stubGlobal("document",Object.assign(new EventTarget(),{hasFocus:()=>true}))
    const create=vi.fn()
    vi.stubGlobal("AudioContext",class {constructor(){create();return ctx}})
    const nav=new NavigationAudio()
    const s=new AudioSession(nav)
    const off=s.mount()
    s.menu("grimfight")
    expect(fetch).not.toHaveBeenCalled()
    nav.enable()
    await settle()
    const music=s.music
    expect(music?.snapshot.state).toBe("Tocando")
    s.enterGame()
    expect(nav.launch()).toBe(ctx)
    const scene={debug:false}
    nav.attach(scene,ctx,ctx.destination,vi.fn())
    expect(s.music).toBe(music)
    music!.select("flight",true,{position:1,failed:vi.fn()})
    await settle()
    expect(music!.sounding("flight")).toBe(true)
    context.state="suspended"
    context.dispatchEvent(new Event("statechange"))
    expect(music!.sounding("flight")).toBe(false)
    context.state="running"
    context.dispatchEvent(new Event("statechange"))
    await settle()
    expect(music!.cursor("flight")).toBe(1)
    const tower={close:vi.fn(),availability:vi.fn()}
    music?.attach(tower)
    expect(create).toHaveBeenCalledTimes(1)
    nav.returnToMenu("uiBack")
    s.menu("grimfight")
    await settle()
    expect(s.music).not.toBe(music)
    expect(tower.close).toHaveBeenCalledOnce()
    expect(s.music?.snapshot.state).toBe("Tocando")
    off()
    expect(s.music).toBeUndefined()
    nav.release()
    expect(context.close).not.toHaveBeenCalled()
})
