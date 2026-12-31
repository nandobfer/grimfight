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
import { rangedActions, restoreRanged } from "../../src/game/systems/Adventure/Expedition/AdventureA09Snapshot"
import { validActions } from "../../src/game/systems/Adventure/Expedition/AdventureA09Validation"
import { rites } from "../../src/game/creature/classes/LastRites"
import { flights, launch } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { CassioBolt } from "../../src/game/objects/Projectile/CassioBolt"
it.each(["hidden","exposed"])("resumes %s without republishing or replaying damage",phase=>{
    const a=adventure()
    a.charge()
    if(phase==="exposed")a.frame(rites.hidden)
    a.frame(15)
    const action=structuredClone(rangedActions(a.u,new Map([[a.t,"foe"]])))!
    expect(validActions(action,"cassio",new Set(["foe"]),()=>true)).toBe(true)
    expect(validActions(action,"cassio",new Set(),()=>true)).toBe(false)
    const b=adventure()
    const hit=vi.spyOn(b.t,"takeDamage"), cast=vi.fn()
    b.u.on("cast",cast)
    b.u.teleportTo(a.u.x,a.u.y)
    restoreRanged(b.u,action,new Map([["foe",b.t]]))
    expect(b.u.ritual?.phase).toBe(phase)
    b.frame(b.u.remainingRite-1)
    expect(hit).not.toHaveBeenCalled()
    b.frame(2)
    b.frame(rites.exposed)
    expect(hit).toHaveBeenCalledTimes(phase==="hidden"?1:0)
    expect(cast).not.toHaveBeenCalled()
    expect(b.u.casting).toBe(false)
})
it("restores a flying bolt only with its registered victim",()=>{
    const a=adventure()
    const shots:CassioBolt[]=[]
    Object.assign(a.scene,{projectiles:{add:(s:CassioBolt)=>shots.push(s),getChildren:()=>shots}})
    a.u.target=a.t
    a.u.landAttack()
    const saved=flights(new Map([[a.u,"cassio"],[a.t,"foe"]]),a.scene)
    expect(saved).toMatchObject([{kind:"cassio",intended:"foe"}])
    launch(saved,new Map([["cassio",a.u]]))
    expect(shots).toHaveLength(1)
    launch(saved,new Map([["cassio",a.u],["foe",a.t]]))
    expect(shots).toHaveLength(2)
    expect(shots[1].intendedTarget).toBe(a.t)
    for(const shot of shots)shot.destroy()
})
