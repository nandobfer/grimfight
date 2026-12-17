import { describe, expect, it } from "vitest"
import { classifyFlameSlashTiming, FLAME_SLASH_MAX_OVERSHOOT } from "../../docs/evidence/gri-69/flameSlashTiming.mjs"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS } from "../../src/game/creature/classes/FandralFlameSlash"

// GRI-69: the browser evidence proves the Flame Slash impact lands on the first sweep update past the
// impact progress (docs/evidence/gri-69/flameSlashTiming.mjs). Progress values are derived from the
// game's own threshold and the allowed overshoot, not fixed numbers.
const threshold = FANDRAL_FLAME_SLASH_IMPACT_PROGRESS
const below = threshold * 0.8
const justPast = threshold + FLAME_SLASH_MAX_OVERSHOOT / 2
const farPast = Math.min(0.99, threshold + FLAME_SLASH_MAX_OVERSHOOT * 1.5)
const health = 100

function updates(...progresses: number[]) {
    // The slash hurts the target on the first update past the threshold; earlier ones see full health.
    return progresses.map((progress, index) => ({ index, at: 100 * (index + 1), progress, targetHealth: health }))
}

const classify = (progresses: number[], impact: { source: "update" | "complete" | null; updateIndex: number | null; progress: number | null; at: number } | undefined) =>
    classifyFlameSlashTiming({ updates: updates(...progresses), impact, healthBefore: health, cleanedAt: 100 * (progresses.length + 1), threshold })

describe("timing of the Flame Slash impact in the browser evidence (GRI-69)", () => {
    it("is conclusive when the impact fires on the first update past the threshold, after an unhurt update", () => {
        const timing = classify([below, justPast, farPast], { source: "update", updateIndex: 1, progress: justPast, at: 200 })
        expect(timing.verdict).toBe("conclusive")
    })

    it("is late when the impact only fires on the next update (0.40, 0.55, 0.98 hitting on 0.98)", () => {
        const timing = classify([below, justPast, farPast], { source: "update", updateIndex: 2, progress: farPast, at: 300 })
        expect(timing.verdict).toBe("late")
    })

    it("is late when an update reached the threshold but only the completion fallback fired the impact", () => {
        const timing = classify([below, justPast], { source: "complete", updateIndex: null, progress: 1, at: 300 })
        expect(timing.verdict).toBe("late")
    })

    it("is inconclusive when the first update past the threshold skipped most of the sweep", () => {
        const timing = classify([below, farPast], { source: "update", updateIndex: 1, progress: farPast, at: 200 })
        expect(timing.verdict).toBe("inconclusive")
    })

    it("is inconclusive without an update before the threshold, or when the sweep jumps straight to its end", () => {
        expect(classify([justPast], { source: "update", updateIndex: 0, progress: justPast, at: 100 }).verdict).toBe("inconclusive")
        expect(classify([below, 1], { source: "complete", updateIndex: null, progress: 1, at: 300 }).verdict).toBe("inconclusive")
    })
})
