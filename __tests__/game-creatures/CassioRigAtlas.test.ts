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
import {readFileSync} from "node:fs"
it("keeps the logical body on every clip and provides a portrait",()=>{
    const {u}=setup()
    const atlas=JSON.parse(readFileSync(`public/assets/spritesheets/characters/${u.name}-rig.json`,"utf8"))
    for(const motion of ["idle","walking","attacking1","attacking2","casting"]) {
        for (const direction of ["up","down","left","right"])
            expect(atlas.frames[`${motion}_${direction}_0`].sourceSize).toEqual({w:64,h:64})
    }
    for(const frame of Object.values<{sourceSize:{w:number;h:number}}>(atlas.frames))
        expect(frame.sourceSize).toEqual({w:64,h:64})
    expect(readFileSync(`public/assets/portraits/${u.name}-rig.webp`).toString("ascii",8,12)).toBe("WEBP")
})
