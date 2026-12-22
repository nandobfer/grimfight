/** Fraction of the attack range where a chase stops, per attack style. */
export type Approach = { melee: number; ranged: number }

/** Distance where a chaser stops: inside the attack range, closer for melee. */
export function approachDistance(range: number, melee: boolean, approach: Approach): number {
    if (!Number.isFinite(range) || range <= 0) return 0
    const fraction = melee ? approach.melee : approach.ranged
    return Math.min(range, Math.max(0, range * fraction))
}

/**
 * Hysteresis between the stop point and the attack range: a chaser settles once it reaches the
 * stop distance and stays settled while the target remains inside the attack range.
 */
export function settled(distance: number, range: number, stop: number, wasSettled: boolean): boolean {
    return distance <= range && (wasSettled || distance <= stop)
}
