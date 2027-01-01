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
import { adventure } from '../support/cassioArena'
import { commandValid } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { rites } from "../../src/game/creature/classes/LastRites"
it.each(["mouse","touch"] as const)("guest %s moves only outside the rite",aimSource=>{
    const {u,t,encounter,control,charge,frame}=adventure()
    const cmd={encounterId:"room",playerId:"guest",sequence:1,moveX:1,moveY:0,aimX:1,aimY:0,aimSource}
    expect(commandValid(cmd,"guest","room")).toBe(true)
    expect(commandValid(cmd,"host","room")).toBe(false)
    encounter.submit(cmd)
    control.prepare({x:0,y:0,width:500,height:500},"cassio")
    frame(1)
    expect(u.target).toBe(t)
    charge()
    encounter.submit({...cmd,sequence:2,moveX:-1})
    control.prepare({x:0,y:0,width:500,height:500},"cassio")
    frame(1)
    expect(u.body.velocity.x).toBeCloseTo(0)
    frame(rites.hidden)
    expect(t.health).toBeLessThan(t.maxHealth)
    frame(rites.exposed)
    expect(u.body.velocity.x).toBeLessThan(0)
})
