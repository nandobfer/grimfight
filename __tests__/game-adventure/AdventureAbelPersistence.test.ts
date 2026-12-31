import { it, expect } from "vitest"
import { arena } from "../support/abel"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { installAnimationClock } from "../support/phaserAnimationClock"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

function timed() {
    const run = arena()
    const manager = run.scene.anims as unknown as FakeAnimationManager
    const clock = installAnimationClock(run.a, [...manager.animations.values()].map(a => ({key:a.key, frames:a.frames.length})))
    const encounter = new AdventureEncounter("a","p")
    const controller = new AdventureController(run.a,encounter,[])
    run.a.control = controller
    encounter.submit({ encounterId:"a", playerId:"p", sequence:1, moveX:0, moveY:0, aimX:1, aimY:0 })
    controller.prepare({x:-300,y:-300,width:600,height:600},"abel")
    return {...run, clock}
}

it("retoma a mesma pose de Penitência no relógio do Phaser", () => {
    const live = timed(), resumed = timed()
    live.a.castAbility()
    live.clock.step(197)
    const saved = pendingCombat(live.a,live.ids,0)
    expect(saved.penance?.frame).toBeGreaterThan(0)
    resumeCombat(resumed.a,saved,new Map())
    expect(resumed.a.penancePose()).toEqual(saved.penance)
    expect(resumed.a.shield).toBe(0)
    for (let i=0;i<40;i++) {
        live.clock.step(16)
        resumed.clock.step(16)
        expect(live.a.casting).toBe(resumed.a.casting)
    }
    expect(resumed.a.casting).toBe(false)
})

it.each([false,true])("retoma o ataque com impacto já resolvido: %s", after => {
    const live = timed(), resumed = timed()
    live.a.empowered = true
    live.a.startAttack()
    for (let i=0;i<80 && live.a.empowered && (after || i<2);i++) live.clock.step(16)
    const saved = pendingCombat(live.a, live.ids,0)
    expect(saved.attack).toBeDefined()
    expect(saved.empowered).toBe(!after)
    expect(!!saved.pending).toBe(!after)
    resumeCombat(resumed.a,saved,new Map([["z",resumed.z]]))
    const hp = resumed.z.health
    for (let i=0;i<100;i++) resumed.clock.step(16)
    expect(resumed.z.health < hp).toBe(!after)
    expect(resumed.a.empowered).toBe(false)
})

it("restaura a carga e não repete sacrifício nem o contato resolvido", () => {
    const { a, ids } = arena()
    a.castAbility()
    a.emit("animationcomplete")
    const before = pendingCombat(a,ids,0)
    const { a: fresh } = arena()
    fresh.health = a.health
    fresh.shield = a.shield
    resumeCombat(fresh,before,new Map())
    expect(fresh.empowered).toBe(true)
    expect([fresh.health,fresh.shield]).toEqual([a.health,a.shield])
    a.landAttack()
    resumeCombat(fresh,pendingCombat(a,ids,0),new Map())
    expect(fresh.empowered).toBe(false)
})
