import { it, expect, vi, afterEach } from "vitest"
import { AudioSession } from "../../src/game/systems/Audio/AudioSession"
import { fixture, settle } from "./musicFixture"

afterEach(()=>vi.unstubAllGlobals())
it("unlocks on gesture, hands Phaser one context and closes it on disposal",async()=>{
    const {context,ctx,fetch}=fixture()
    vi.stubGlobal("window",new EventTarget())
    vi.stubGlobal("document",Object.assign(new EventTarget(),{hasFocus:()=>true}))
    const s=new AudioSession()
    const off=s.mount()
    s.menu("grimfight")
    expect(fetch).not.toHaveBeenCalled()
    window.dispatchEvent(new Event("pointerdown"))
    expect(s.music).toBeUndefined()
    vi.stubGlobal("AudioContext",class {constructor(){return ctx}})
    window.dispatchEvent(new Event("keydown"))
    await settle()
    expect(s.music?.snapshot.state).toBe("Tocando")
    expect(s.launch()).toBe(ctx)
    expect(s.attach(ctx,ctx.destination,vi.fn())?.ctx).toBe(ctx)
    s.close(ctx)
    off()
    expect(context.close).toHaveBeenCalledTimes(1)
})
