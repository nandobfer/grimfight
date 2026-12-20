import { expect, it, vi } from "vitest"
import { corridor } from "./partyCorridor"
import { AdventureCompanionEvasion } from "../../src/game/systems/Adventure/Party/AdventureCompanionEvasion"
import { bodyExtentsOf } from "../../src/game/systems/Movement/ArenaBounds"
import { hit, type Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import { distance, DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { DungeonLayout, tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"

it("após descongelar alcança a saída estreita da faixa no canto antes do impacto", () => {
    const map = new DungeonLayout(14, 14, 0)
    map.carve(1, 1, 12, 12)
    const nav = new DungeonNavigation(new DungeonGeometry(map))
    const body = { left: 16, right: 16, top: 24, bottom: 8 }
    const point = (x: number, y: number) => ({ x: tile + body.left + x, y: tile + body.top + y })
    const p = point(1, 20)
    const strike: Strike = { kind: 3, shape: "strip", radius: 43, origin: point(15, 50), angle: -Math.PI / 4,
        length: 100, points: [point(15 + 50 * Math.SQRT2, 50 - 50 * Math.SQRT2)], duration: 950, remaining: 400 }
    const plan = new AdventureCompanionEvasion(strike)
    expect(hit(strike, p)).toBe(true)
    expect(plan.next(p, 0, nav, body, 0)).toBeUndefined()
    const speed = 90, step = 10
    while (strike.remaining > 0) {
        const target = plan.next(p, speed, nav, body, strike.duration - strike.remaining)
        if (target) {
            const ratio = Math.min(1, speed * step / 1000 / distance(p, target))
            const next = { x: p.x + ratio * (target.x - p.x), y: p.y + ratio * (target.y - p.y) }
            expect(nav.clear(p, next, body)).toBe(true)
            Object.assign(p, next)
        }
        strike.remaining -= step
    }
    expect(hit(strike, p)).toBe(false)
    expect(distance(p, point(0, 0))).toBeLessThan(5)
})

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
