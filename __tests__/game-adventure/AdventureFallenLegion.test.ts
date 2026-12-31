import { it, expect } from "vitest"
import { arena, legion } from "../support/legionArena"
import { characterDetails } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
it("uses continuous aim, falls back to the target, locks on order and survives a freeze after launch", () => {
    const { u, t, l, hit, cast } = arena()
    cast()
    let manual = true
    Object.assign(u, { control: { legionAim: () => (manual ? { x: -1, y: -1 } : undefined), clearLine: () => true } })
    l.tick(10)
    expect(l.state?.angle).toBeCloseTo((-3 * Math.PI) / 4)
    expect(characterDetails(u).active).toBe(true)
    manual = false
    l.tick(10)
    const angle = l.state!.angle
    expect(angle).toBeGreaterThan(0)
    hit()
    t.setPosition(50, 50)
    l.tick(legion.prepare)
    expect(l.state?.angle).toBe(angle)
    u.frozen = true
    l.tick(legion.advance)
    expect(characterDetails(u).active).toBe(false)
})
