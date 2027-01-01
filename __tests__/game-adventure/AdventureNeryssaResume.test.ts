import { setup } from "../support/neryssaArena"
import { expect, it } from "vitest"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import type { Creature } from "../../src/game/creature/Creature"
it("retoma o trecho pendente sem repetir dano e reconcilia a corrente no convidado", () => {
    const { scene, unit, target, refill, tick, events } = setup()
    const ids = new Map<Creature, string>([
        [unit, "hero"],
        [target, "mob"],
    ])
    const wire = new AdventureA10Events(scene, [unit, target])
    refill()
    tick()
    tick(12)
    const frame = wire.capture(),
        s = pendingCombat(unit, ids, 0),
        hp = target.health
    expect(frame.tides?.[0].offensive).toBe(false)
    wire.apply(frame)
    expect(target.health).toBe(hp)
    events.emit("shutdown")
    expect(unit.currents.size).toBe(0)
    resumeCombat(unit, s, new Map(Array.from(ids, ([u, id]) => [id, u])))
    expect([...unit.currents][0].state.elapsed).toBe(12)
    tick()
    expect(unit.shield).toBeGreaterThan(0)
    expect(target.health).toBe(hp)
    tick()
    expect(target.health).toBeLessThan(hp)
    wire.apply(wire.capture())
    wire.dispose()
})

it("restaura duas correntes em lados distintos e mantém a proteção anterior", () => {
    const { unit, target, refill, tick, events } = setup()
    const ids = new Map<Creature, string>([
        [unit, "hero"],
        [target, "mob"],
    ])
    const units = new Map(Array.from(ids, ([u, id]) => [id, u] as const))
    const legacy = pendingCombat(unit, ids, 0)
    delete legacy.tides
    resumeCombat(unit, legacy, units)
    expect(unit.currents.size).toBe(0)
    refill()
    tick()
    refill()
    tick(10)
    unit.gainShield(10)
    const s = JSON.parse(JSON.stringify(pendingCombat(unit, ids, 0)))
    expect(s.tides.map((t: { done: number }) => t.done)).toEqual([1, 0])
    events.emit("shutdown")
    const before = target.health
    resumeCombat(unit, s, units)
    expect(unit.mana).toBe(0)
    expect(unit.shield).toBe(10)
    expect(target.health).toBe(before)
    tick()
    expect(unit.shield).toBeGreaterThan(10)
    expect(target.health).toBeLessThan(before)
    tick()
    tick()
    expect(unit.currents.size).toBe(0)
})
