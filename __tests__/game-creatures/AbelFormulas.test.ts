import { it, expect } from "vitest"
import { martyrdom, divineProtection, sacrifice, absolution } from "../../src/game/creature/classes/AbelFormulas"

it("escala a fé com a vida, e a proteção com o AP relativo ao nível", () => {
    expect(martyrdom(0, 0)).toBe(1)
    for (const hp of [100, 75, 50, 25, 1]) expect(martyrdom(hp, 100)).toBeCloseTo(2 - hp / 100)
    expect(divineProtection(100, 150, 75)).toBe(divineProtection(100, 100, 50))
    expect(sacrifice(10, 550)).toBe(9)
    expect(sacrifice(1, 550)).toBe(0)
})

it.each([[35, 0], [0, 50], [42, 60]])("D6: reduz Absolvição em 10% com AD %i e AP %i", (ad, ap) => {
    const previous = 3.5 * ad + 2 * ap
    expect(absolution(ad, ap)).toBeCloseTo(previous * 0.9, 8)
})

it("soma as contribuições de AD e AP e acompanha o ganho de atributos", () => {
    const damage = absolution(35, 50)
    expect(Number.isFinite(damage)).toBe(true)
    expect(damage).toBeGreaterThan(0)
    expect(absolution(0, 0)).toBe(0)
    expect(damage).toBeCloseTo(absolution(35, 0) + absolution(0, 50))
    expect(absolution(70, 100)).toBeCloseTo(2 * damage)
})
