/** Damage of the n-th chain hit (0 = first target), decaying each jump. */
export function chainDamage(baseDamage: number, jumpIndex: number, ratio: number): number {
    return baseDamage * ratio ** Math.max(0, jumpIndex)
}

export interface ChainCandidate<T> {
    target: T
    x: number
    y: number
}

/**
 * Order chain targets greedily: each next target is the closest to the one hit
 * before, starting from `source`. Used to link the lightning without repeats.
 */
export function orderChainTargets<T>(source: { x: number; y: number }, candidates: ChainCandidate<T>[], maxTargets: number, clear?:(a:typeof source,b:typeof source)=>boolean): T[] {
    const pool = candidates.slice()
    const ordered: T[] = []
    let from = source

    while (ordered.length < maxTargets && pool.length > 0) {
        let bestIndex = -1
        let bestDistance = Number.POSITIVE_INFINITY

        for (let i = 0; i < pool.length; i++) {
            const distance = Math.hypot(pool[i].x - from.x, pool[i].y - from.y)
            if (distance < bestDistance && (!clear || clear(from,pool[i]))) {
                bestDistance = distance
                bestIndex = i
            }
        }

        if(bestIndex<0) break
        const chosen = pool.splice(bestIndex, 1)[0]
        ordered.push(chosen.target)
        from = chosen
    }

    return ordered
}
