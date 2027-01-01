import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { setup } from '../support/cassioArena'
import { rites } from "../../src/game/creature/classes/LastRites"
it("the mark follows after physics and releases its listener at impact",()=>{
    const {scene,charge,frame,t,fx}=setup()
    const initial=scene.events.listenerCount("postupdate")
    charge()
    const mark=fx.find(f=>f.sprite==="fx-last-rites-mark")!
    t.setPosition(310,140).setDepth(9).setScale(2)
    scene.events.emit("postupdate")
    expect(mark).toMatchObject({x:310,y:-8,depth:10,scaleX:2})
    frame(rites.hidden)
    expect(scene.events.listenerCount("postupdate")).toBe(initial)
    expect(mark.active).toBe(false)
})
