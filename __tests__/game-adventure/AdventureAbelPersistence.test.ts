import { it, expect, vi } from "vitest"
import { arena, duel } from "../support/abel"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

function timed() {
    const run = duel()
    const encounter = new AdventureEncounter("a","p")
    const controller = new AdventureController(run.a,encounter,[])
    run.a.control = controller
    encounter.submit({ encounterId:"a", playerId:"p", sequence:1, moveX:0, moveY:0, aimX:1, aimY:0 })
    controller.prepare({x:-300,y:-300,width:600,height:600},"abel")
    return run
}

it("retoma a recuperação com mana cheia e conjura sem repetir o impacto", () => {
    const live = timed(), resumed = timed()
    live.s.x = resumed.s.x = 1000
    live.a.manaPerSecond = 0
    live.a.mana = live.a.maxMana - live.a.manaPerAttack
    const before = live.z.health
    live.until(() => live.a.mana === live.a.maxMana)
    expect(live.z.health).toBeLessThan(before)
    const saved = pendingCombat(live.a,live.ids,0)
    expect(saved.attack).toBeDefined()
    expect(saved.pending).toBeUndefined()
    resumed.a.mana = live.a.mana
    resumed.z.health = live.z.health
    const cast = vi.fn()
    resumed.a.on("cast",cast)
    resumeCombat(resumed.a,saved,new Map([["z",resumed.z]]))
    expect(resumed.a.attacking).toBe(true)
    resumed.until(() => resumed.a.casting)
    expect(resumed.z.health).toBe(live.z.health)
    expect(resumed.a.mana).toBe(0)
    expect(resumed.a.empowered).toBe(true)
    expect(cast).toHaveBeenCalledOnce()
})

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
