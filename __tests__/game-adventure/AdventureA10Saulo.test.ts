import { expect, it } from "vitest"
import { crossing } from "../../src/game/systems/Adventure/Heroes/AdventureSpecialActions"

it("atravessa a vítima e só inverte no extremo da patrulha", () => {
    const u = { x: 0, y: 0 },
        t = { x: 10, y: 0 },
        clear = () => true
    const first = crossing(u, t, false, 10, clear)!
    expect(first.end.x).toBeGreaterThan(t.x)
    expect(crossing({ x: 12, y: 0 }, t, false, 10, clear, first)).toBe(first)
    expect(crossing(first.end, t, false, 10, clear, first)!.end.x).toBeLessThan(t.x)
    expect(crossing(u, t, true, 10, clear, first)!.end.x).toBeLessThan(u.x)
    expect(crossing(u, t, true, 10, (p) => p.x > 0 && Math.abs(p.y) < 1)?.end.x).toBeGreaterThan(0)
    expect(crossing(u, t, false, 10, () => false, first)).toBeUndefined()
})
