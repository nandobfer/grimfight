import { it, expect } from "vitest"
import { arena } from "../support/legionArena"
import { Battlefield } from "../../src/game/systems/FallenLegion/FallenLegionCollision"
import { Formation } from "../../src/game/systems/FallenLegion/FallenLegionFormation"
it("grows from the center and compresses crowded ranks without deleting logical units", () => {
    const { l, cast } = arena()
    cast()
    const s = { ...l.state!, angle: 0, count: 12 }
    const { slots } = new Formation(new Battlefield(), s)
    expect(slots).toHaveLength(s.count)
    expect(slots[0].y + slots[1].y).toBe(2 * s.y)
    expect(slots[8].x).toBeLessThan(slots[0].x)
    const crowded = new Formation(new Battlefield({ left: 100, right: 350, top: 168, bottom: 232 }), { ...s, count: 1000 })
    expect(crowded.slots.reduce((sum, p) => sum + p.weight, 0)).toBe(1000)
    expect(crowded.slots.every((p) => p.y >= 174 && p.y <= 226 && p.x >= 106)).toBe(true)
})
