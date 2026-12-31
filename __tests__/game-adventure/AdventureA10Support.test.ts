import { expect, it, vi } from "vitest"
import { DranhoChannelController, DRANHO_CHANNEL_TICK_MS } from "../../src/game/creature/classes/DranhoChannel"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import type { Creature } from "../../src/game/creature/Creature"

it("Dranho preserva a fração do pulso só no mesmo alvo", () => {
    const first = new DranhoChannelController(),
        second = new DranhoChannelController(),
        target = { active: true, canBeTargeted: true }
    const hooks = { isCurrentTarget: () => true, isCasterAlive: () => true, dealDamage: vi.fn() }
    const half = DRANHO_CHANNEL_TICK_MS / 2
    first.advance(target, half, hooks)
    const state = first.snapshot()!
    second.resume(state.target, state.elapsed)
    second.advance(target, half, hooks)
    expect(hooks.dealDamage).toHaveBeenCalledOnce()
    second.advance(target, half, hooks)
    second.advance({ ...target }, half, hooks)
    expect(hooks.dealDamage).toHaveBeenCalledOnce()
})
it.each(["melo", "helyna", "melisandre", "jacrost", "neryssa", "saulo"])("%s respeita cobertura antes de consumir mana", (name) => {
    const ally = { x: 50, y: 10, active: true, health: 5, maxHealth: 10, canBeTargeted: true }
    const u = {
        ...ally,
        x: 10,
        name,
        health: 10,
        stance: "back",
        team: { getChildren: () => [u, ally] },
        getEnemyTeam: () => ({ getChildren: () => [ally] }),
    }
    const walls = [{ x: 30, y: 0, width: 5, height: 30 }]
    const ctrl = new AdventureController(u as unknown as Creature, new AdventureEncounter("a", "b"), walls)
    expect(ctrl.canCast()).toBe(false)
    walls.pop()
    expect(ctrl.canCast()).toBe(true)
    ally.x += 10000
    expect(ctrl.canCast()).toBe(false)
    u.health = 1
    expect(ctrl.canCast()).toBe(["melo", "helyna"].includes(name))
})
