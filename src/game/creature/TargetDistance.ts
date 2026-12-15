/**
 * Distance helpers used every frame by every fighting creature (Phaser-free).
 * Squared distances only: the choices are comparisons, never absolute lengths.
 */

export interface TargetCandidate {
    x: number
    y: number
    active: boolean
    canBeTargeted: boolean
}

/** True when (bx, by) is within `range` of (ax, ay); a negative range never matches. */
export function isWithinRange(ax: number, ay: number, bx: number, by: number, range: number): boolean {
    if (!(range >= 0)) return false
    const dx = bx - ax
    const dy = by - ay
    return dx * dx + dy * dy <= range * range
}

/**
 * Closest (or farthest) active, targetable candidate, scanning `first` and then
 * `second` in order. Ties keep the earlier candidate, as the original scan did.
 */
export function pickTargetByDistance<T extends TargetCandidate>(
    x: number,
    y: number,
    first: readonly T[],
    second: readonly T[] | undefined,
    closest: boolean
): T | undefined {
    let chosen: T | undefined
    let chosenDistSq = 0

    for (let pass = 0; pass < 2; pass++) {
        const list = pass === 0 ? first : second
        if (!list) continue

        for (let index = 0; index < list.length; index++) {
            const candidate = list[index]
            if (!candidate.active || !candidate.canBeTargeted) continue

            const dx = candidate.x - x
            const dy = candidate.y - y
            const distSq = dx * dx + dy * dy
            if (!chosen || (closest ? distSq < chosenDistSq : distSq > chosenDistSq)) {
                chosen = candidate
                chosenDistSq = distSq
            }
        }
    }

    return chosen
}
