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
import { CassioBolt } from "../../src/game/objects/Projectile/CassioBolt"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
it("the original target owns contact even when the archer changes focus",()=>{
    const {scene,addEnemy,u,t,overlaps,resolveProjectiles}=setup()
    const other=addEnemy(MonsterRegistry.create("skeleton",scene),160,100)
    u.target=t
    u.landAttack()
    const bolt=overlaps[0].projectile as CassioBolt
    expect(bolt).toBeInstanceOf(CassioBolt)
    expect(bolt.body.sourceWidth*bolt.scaleX).toBeCloseTo(4)
    const hp=other.health
    u.target=other
    resolveProjectiles()
    expect(other.health).toBe(hp)
    expect(bolt.active).toBe(true)
    const initial=t.health
    u.target=t
    resolveProjectiles()
    expect(t.health).toBeLessThan(initial)
    expect(overlaps.every(o=>o.destroyed)).toBe(true)
})
