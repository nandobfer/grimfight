import { expect, it } from "vitest"
import {
    advanceLifeTide,
    contains,
    lifeTidePushDestination,
    lifeTideSpawnPoint,
    lowestHealthRatioTarget,
} from "../../src/game/systems/LifeTide/LifeTideRules"

it("prioriza percentual, preserva empates e ignora mortos e inelegíveis", () => {
    const a = { health: 9, maxHealth: 10 },
        b = { health: 10, maxHealth: 100 },
        c = { ...b }
    const units = [a, b, c, { health: 0, maxHealth: 100 }]
    expect(lowestHealthRatioTarget(units, () => true)).toBe(b)
    expect(lowestHealthRatioTarget(units, (u) => u !== b)).toBe(c)
    expect(lowestHealthRatioTarget(units, () => false)).toBeUndefined()
})
it("entra por fora de todos os lados e para antes do obstáculo", () => {
    const area = { x: -10, y: -25, width: 70, height: 80 }
    for (const n of [0, 0.25, 0.5, 0.75, 0.999]) expect(contains(area, lifeTideSpawnPoint(area, n, 5))).toBe(false)
    expect(lifeTidePushDestination(area, 0, 20, (p) => p.x < 0)?.x).toBe(-1)
    expect(advanceLifeTide(area, { x: 0, y: 0 }, 100, 1000, 0)).toMatchObject({ x: 0, y: 0, arrived: true })
    expect(advanceLifeTide(area, area, 100, 1, 10).arrived).toBe(false)
})
