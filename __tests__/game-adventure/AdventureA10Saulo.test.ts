import { expect, it } from "vitest"
import { crossing, crossingOngoing } from "../../src/game/systems/Adventure/Heroes/AdventureSpecialActions"

const stride = 10
const open = () => true

it("atravessa a vítima e só volta depois de chegar ao outro lado", () => {
    const u = { x: 0, y: 0 },
        t = { x: 10, y: 0 }
    const first = crossing(u, t, stride, open)!
    expect(first.end.x).toBeGreaterThan(t.x)
    expect(first.fleeing).toBe(false)
    // Passing over the victim keeps the same endpoint.
    expect(crossing({ x: 12, y: 0 }, t, stride, open, first)).toBe(first)
    // At the endpoint the next crossing heads back through the victim.
    expect(crossing(first.end, t, stride, open, first)!.end.x).toBeLessThan(t.x)
})

it("conta como chegada a ultrapassagem do ponto entre duas decisões", () => {
    const t = { x: 10, y: 0 }
    const first = crossing({ x: 0, y: 0 }, t, stride, open)!
    const previous = { x: first.end.x - 3, y: 0 },
        overshoot = { x: first.end.x + stride / 2, y: 0 }
    expect(crossingOngoing(overshoot, first, stride, open)).toBe(true)
    expect(crossingOngoing(overshoot, first, stride, open, previous)).toBe(false)
    expect(crossing(overshoot, t, stride, open, first, previous)!.end.x).toBeLessThan(t.x)
})

it("prefere um passo mais curto além da vítima antes de contorná-la", () => {
    const u = { x: 0, y: 0 },
        t = { x: 10, y: 0 }
    const short = crossing(u, t, stride, (p) => p.x < t.x + stride * 0.75)!
    expect(short.end.x).toBeGreaterThan(t.x)
    expect(short.end.y).toBeCloseTo(0)
    const around = crossing(u, t, stride, (p) => p.x <= t.x)!
    expect(Math.abs(around.end.y)).toBeGreaterThan(0)
})

it("recalcula travessias antigas de fuga e desiste sem ponto livre", () => {
    const u = { x: 0, y: 0 },
        t = { x: 10, y: 0 }
    const legacy = { end: { x: -10, y: 0 }, fleeing: true }
    const next = crossing(u, t, stride, open, legacy)!
    expect(next).not.toBe(legacy)
    expect(next.fleeing).toBe(false)
    expect(next.end.x).toBeGreaterThan(t.x)
    expect(crossing(u, t, stride, () => false, next)).toBeUndefined()
})
