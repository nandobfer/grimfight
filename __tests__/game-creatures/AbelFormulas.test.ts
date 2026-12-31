import { it, expect } from "vitest"
import { martyrdom, divineProtection, sacrifice, absolution } from "../../src/game/creature/classes/AbelFormulas"

it("escala a fé com a vida, e a proteção com o AP relativo ao nível", () => {
    expect(martyrdom(0, 0)).toBe(1)
    for (const hp of [100, 75, 50, 25, 1]) expect(martyrdom(hp, 100)).toBeCloseTo(2 - hp / 100)
    expect(divineProtection(100, 150, 75)).toBe(divineProtection(100, 100, 50))
    expect(absolution(35, 50)).toBe(222.5)
    expect(sacrifice(10, 550)).toBe(9)
    expect(sacrifice(1, 550)).toBe(0)
})
