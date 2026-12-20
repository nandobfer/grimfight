import { expect, it, vi } from "vitest"
import { corridor } from "./partyCorridor"
import { AdventureCompanionEvasion } from "../../src/game/systems/Adventure/Party/AdventureCompanionEvasion"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { hit, type Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import { distance } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"

function fixture() {
    const env = corridor()
    const { x, y } = env.actor
    const strike: Strike = { kind: 2, origin: { x, y }, points: [{ x: x - 8, y }, { x: x + 8, y }], angle: 0, radius: 50, length: 0, duration: 900, remaining: 900 }
    return { ...env, strike, body: bodyExtentsOf(env.actor) }
}

it("evita a porta fechada, mantém a saída sem buscas repetidas e respeita a união", () => {
    const { actor, nav, body, strike } = fixture()
    const route = vi.spyOn(nav, "route")
    const plan = new AdventureCompanionEvasion(strike)
    const step = plan.next(actor, 180, nav, body, 1)!
    expect(step.x).toBeLessThan(actor.x)
    expect(hit(strike, step)).toBe(false)
    expect(nav.clear(actor, step, body)).toBe(true)
    for (let i = 1; i < 12; i++) {
        actor.x -= 2
        expect(plan.next(actor, 180, nav, body, i * 16)).toBe(step)
    }
    expect(route).not.toHaveBeenCalled()
})

it("reduz a margem com pouco tempo e ainda tenta sair se o prazo for insuficiente", () => {
    const { actor, nav, body, strike } = fixture()
    const choose = (ms: number) => new AdventureCompanionEvasion({ ...strike, remaining: ms }).next(actor, 180, nav, body, 1)!
    expect(distance(actor, choose(365))).toBeLessThan(distance(actor, choose(900)))
    expect(choose(10).x).toBeLessThan(actor.x)
})
