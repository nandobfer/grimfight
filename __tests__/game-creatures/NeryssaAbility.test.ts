import { expect, it } from "vitest"
import { lifeTideImpactCount, lifeTidePower } from "../../src/game/creature/classes/NeryssaAbility"

it.each([
    [0, 3],
    [40, 3],
    [49.999999, 3],
    [50, 5],
    [50.000001, 5],
    [100, 7],
    [150, 9],
    [300, 15],
    [2000, 83],
])("bônus %s%% em diferentes níveis", (percent, hits) => {
    for (const base of [50, 71.4, 110.35, 5000]) {
        const ap = base * (1 + percent / 100)
        expect(lifeTideImpactCount(ap, base)).toBe(hits)
        expect(lifeTidePower(ap, true)).toBe(ap)
        expect(lifeTidePower(ap, false)).toBeCloseTo(0.8 * ap)
    }
})
