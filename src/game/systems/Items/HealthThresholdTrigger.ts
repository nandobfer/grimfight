import { hitReachesHealthRatio, type DamageHit } from "../../creature/components/CreatureDamage"
import { Lifetime, type LifetimeEmitter } from "../../tools/Lifetime"

/** Holder watched by a health threshold: an emitter of `damage-taken` with current and max health. */
export interface HealthThresholdHolder extends LifetimeEmitter {
    health: number
    maxHealth: number
}

/** Whether a once-per-battle effect may still fire, and the way to spend it. */
export interface TriggerCharge {
    available(): boolean
    consume(): void
}

/**
 * Spent charges of one modifier copy, per holder and per battle. A stat refresh in the middle
 * of a battle re-arms the listener but not the charge: it stays spent until the next battle
 * starts. Without a battle identity (`currentBattle` returns undefined) every arming is fresh.
 */
export class BattleChargeLedger {
    private readonly spent = new WeakMap<object, number>()

    constructor(private readonly currentBattle: () => number | undefined) {}

    charge(holder: object): TriggerCharge {
        return {
            available: () => {
                const battle = this.currentBattle()
                return battle === undefined || this.spent.get(holder) !== battle
            },
            consume: () => {
                const battle = this.currentBattle()
                if (battle !== undefined) this.spent.set(holder, battle)
            },
        }
    }
}

/** True when `health` is at or below `ratio` of `maxHealth`; a holder without max health never qualifies. */
export function isAtOrBelowHealthRatio(health: number, maxHealth: number, ratio: number, hit?: DamageHit): boolean {
    if (!(maxHealth > 0)) return false
    if (hit) {
        // This error bound selects the exact comparison; it never widens the execution range.
        const roundoff = 8 * Number.EPSILON * Math.max(maxHealth, hit.healthBefore, hit.damage, hit.shield)
        if (Math.abs(health - maxHealth * ratio) <= roundoff) return hitReachesHealthRatio(hit, maxHealth, ratio)
    }
    return health / maxHealth <= ratio
}

/**
 * Fires `onTrigger` once, the first time damage leaves the holder at or below `threshold`
 * of its max health. The damage listener lives in a child lifetime of `scope`: firing
 * disposes it (so the very subscription goes away, which `holder.off(handler)` cannot do
 * for a scoped listener), and renewing or releasing `scope` disarms a pending trigger.
 * With a `charge`, checked when the threshold is reached (never when arming, so a refresh
 * before the battle starts always arms), a trigger re-armed by a refresh in the same battle
 * never fires again once the charge is spent; without one, each arming fires at most once.
 */
export function armHealthThresholdTrigger(
    scope: Lifetime,
    holder: HealthThresholdHolder,
    threshold: number,
    onTrigger: () => void,
    charge?: TriggerCharge
): void {
    if (scope.disposed) return

    const trigger = new Lifetime()
    const disarm = () => trigger.dispose()
    scope.add(disarm)

    let fired = false
    trigger.on(holder, "damage-taken", () => {
        if (fired || !isAtOrBelowHealthRatio(holder.health, holder.maxHealth, threshold)) return

        fired = true
        if (charge && !charge.available()) {
            trigger.dispose()
            scope.release(disarm)
            return
        }
        charge?.consume()
        trigger.dispose()
        scope.release(disarm)
        onTrigger()
    })
}
