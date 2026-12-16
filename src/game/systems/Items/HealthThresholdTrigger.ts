import { Lifetime, type LifetimeEmitter } from "../../tools/Lifetime"

/** Holder watched by a health threshold: an emitter of `damage-taken` with current and max health. */
export interface HealthThresholdHolder extends LifetimeEmitter {
    health: number
    maxHealth: number
}

/** True when `health` is at or below `ratio` of `maxHealth`; a holder without max health never qualifies. */
export function isAtOrBelowHealthRatio(health: number, maxHealth: number, ratio: number): boolean {
    if (!(maxHealth > 0)) return false
    return health / maxHealth <= ratio
}

/**
 * Fires `onTrigger` once, the first time damage leaves the holder at or below `threshold`
 * of its max health. The damage listener lives in a child lifetime of `scope`: firing
 * disposes it (so the very subscription goes away, which `holder.off(handler)` cannot do
 * for a scoped listener), and renewing or releasing `scope` disarms a pending trigger.
 * Each application of the modifier (one per round refresh) arms a fresh trigger.
 */
export function armHealthThresholdTrigger(scope: Lifetime, holder: HealthThresholdHolder, threshold: number, onTrigger: () => void): void {
    if (scope.disposed) return

    const trigger = new Lifetime()
    const disarm = () => trigger.dispose()
    scope.add(disarm)

    let fired = false
    trigger.on(holder, "damage-taken", () => {
        if (fired || !isAtOrBelowHealthRatio(holder.health, holder.maxHealth, threshold)) return

        fired = true
        trigger.dispose()
        scope.release(disarm)
        onTrigger()
    })
}
