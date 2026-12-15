export interface BanguelaOrbTarget {
    active: boolean
}

/**
 * Decides whether a prepared Flaming Orb may fire: the caster must still be alive
 * and its current target must exist and be active. Otherwise the orb is released.
 */
export function resolveBanguelaOrbTarget<T extends BanguelaOrbTarget>(casterActive: boolean, target?: T | null): T | undefined {
    if (!casterActive) return undefined
    if (!target || !target.active) return undefined
    return target
}
