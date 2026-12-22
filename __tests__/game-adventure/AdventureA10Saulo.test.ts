import { expect, it } from "vitest"
import { arrival, crossing, crossingOngoing } from "../../src/game/systems/Adventure/Heroes/AdventureSpecialActions"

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

it("com a parede logo atrás da vítima, passa alguns pixels além dela e nunca recua para o próprio lado", () => {
    const u = { x: 0, y: 0 },
        t = { x: 10, y: 0 }
    // Corridor: only a sliver past the victim, nothing beside it.
    const corridor = (wall: number) => (p: { x: number; y: number }) => Math.abs(p.y) < 1e-6 && p.x <= wall
    const sliver = crossing(u, t, stride, corridor(t.x + stride / 4))!
    expect(sliver.end.x).toBeGreaterThan(t.x)
    expect(sliver.end.x).toBeLessThanOrEqual(t.x + stride / 4)
    // Less room than the shortest step: still the farthest free point past the victim, and arriving there means going past it.
    const tight = crossing(u, t, stride, corridor(t.x + stride / 16))!
    expect(tight.end.x).toBeGreaterThan(t.x)
    expect(tight.end.x).toBeLessThanOrEqual(t.x + stride / 16)
    expect(tight.end.x - arrival(tight, stride)).toBeGreaterThan(t.x)
    expect(crossingOngoing({ x: t.x, y: 0 }, tight, stride, corridor(t.x + stride / 16), { x: t.x - 1, y: 0 })).toBe(true)
    // Even a gap far below a pixel is used.
    for (const gap of [stride / 1000, stride / 1e6]) {
        const hair = crossing(u, t, stride, corridor(t.x + gap))!
        expect(hair.end.x).toBeGreaterThan(t.x)
        expect(hair.end.x).toBeLessThanOrEqual(t.x + gap)
        expect(hair.end.x - arrival(hair, stride)).toBeGreaterThan(t.x)
    }
    // No room at all past the victim: no crossing, rather than a retreat on Saulo's side.
    expect(crossing(u, t, stride, corridor(t.x))).toBeUndefined()
    expect(crossing({ x: t.x - stride, y: 0 }, t, stride, corridor(t.x))).toBeUndefined()
})

it("sobre a vítima, volta pelo caminho de onde veio", () => {
    const t = { x: 10, y: 0 }
    const back = crossing(t, t, stride, open, undefined, { x: t.x - 1, y: 0 })!
    expect(back.end.x).toBeLessThan(t.x)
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
