// Timing of one Flame Slash impact on the real sweep tween (GRI-69 evidence), shared by the browser
// check (fandral-check.mjs imports it in the page) and its Vitest test.
//
// The game fires the impact from the first update of the sweep tween whose progress reaches the impact
// progress, or from the tween's completion when no update got there (a fallback). A sample proves the
// timing only when it shows that first eligible update close to the threshold: an update before it
// with the target not yet hurt by the slash, then the impact fired by exactly that update, before the
// sweep completes.

/** Largest progress past the threshold the first eligible update may land at for the sample to show the timing. */
export const FLAME_SLASH_MAX_OVERSHOOT = 0.25

/**
 * @param {{
 *   updates: { index: number, at: number, progress: number, targetHealth?: number }[],
 *   impact: { source: "update" | "complete" | null, updateIndex: number | null, progress: number | null, at: number } | undefined,
 *   healthBefore: number | undefined,
 *   cleanedAt: number | undefined,
 *   threshold: number,
 *   maxOvershoot?: number,
 * }} sample
 * @returns {{ verdict: "conclusive" | "late" | "inconclusive", reason: string, [key: string]: unknown }}
 */
export function classifyFlameSlashTiming({ updates, impact, healthBefore, cleanedAt, threshold, maxOvershoot = FLAME_SLASH_MAX_OVERSHOOT }) {
    const unhurtBefore = updates.filter((update) => update.progress < threshold && healthBefore !== undefined && update.targetHealth !== undefined && update.targetHealth >= healthBefore)
    const firstEligible = updates.find((update) => update.progress >= threshold)
    const facts = {
        threshold,
        updates: updates.length,
        updatesBeforeImpactUnhurt: unhurtBefore.length,
        lastProgressBeforeImpact: unhurtBefore.length ? unhurtBefore[unhurtBefore.length - 1].progress : null,
        firstEligibleUpdate: firstEligible ? { index: firstEligible.index, progress: firstEligible.progress } : null,
        impactSource: impact?.source ?? null,
        impactUpdateIndex: impact?.updateIndex ?? null,
        progressAtImpact: impact?.progress ?? null,
        impactBeforeCompletion: Boolean(impact && cleanedAt !== undefined && impact.at < cleanedAt && impact.source === "update" && impact.progress < 1),
    }
    const verdict = (value, reason) => ({ ...facts, verdict: value, reason, conclusive: value === "conclusive" })
    if (!impact) return verdict("late", "no impact")
    // An eligible update came and the impact did not fire on it: fired on a later update, or only by the completion fallback.
    if (firstEligible && firstEligible.progress < 1) {
        if (impact.source !== "update") return verdict("late", `impact from ${impact.source}, though update ${firstEligible.index} reached ${firstEligible.progress}`)
        if (impact.updateIndex !== firstEligible.index) return verdict("late", `impact on update ${impact.updateIndex}, not on the first eligible update ${firstEligible.index}`)
    }
    if (unhurtBefore.length === 0) return verdict("inconclusive", "no update before the threshold with the target unhurt")
    if (!firstEligible || firstEligible.progress >= 1) return verdict("inconclusive", "no update between the threshold and the end of the sweep")
    if (firstEligible.progress - threshold > maxOvershoot) return verdict("inconclusive", `the first eligible update skipped to ${firstEligible.progress}`)
    if (!facts.impactBeforeCompletion) return verdict("late", "impact not before the completion of the sweep")
    return verdict("conclusive", "impact on the first update past the threshold")
}
