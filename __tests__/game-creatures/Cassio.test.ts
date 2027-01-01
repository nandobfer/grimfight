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
import { rites } from '../../src/game/creature/classes/LastRites'
it("registered sheet, progression and no free mana from a combat refresh",()=>{
    const {u,frame}=setup()
    expect(u.mana).toBe(rites.initialMana)
    expect(u.getAbilityDescription()).toContain(`${rites.ad*100}% AD`)
    expect(u.getAbilityDescription()).toContain(`${rites.ap*100}% AP`)
    frame(100)
    const before=u.mana
    u.refreshStats()
    expect(u.mana).toBe(before)
    const ad=u.attackDamage
    u.levelUp()
    expect(u.attackDamage).toBeGreaterThan(ad)
})
