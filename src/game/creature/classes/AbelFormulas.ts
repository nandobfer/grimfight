export const absolutionRadius = 1.5 * 64

export function martyrdom(hp: number, max: number) {
    return max > 0 ? 2 - Math.min(1, Math.max(0, hp / max)) : 1
}

export function divineProtection(value: number, ap: number, base: number) {
    return value * (base > 0 ? 1 + 0.25 * ap / base : 1)
}

export function sacrifice(hp: number, max: number) {
    return Math.max(0, Math.min(max * 0.2, hp - 1))
}

export function absolution(ad: number, ap: number) {
    return 3.5 * ad + 2 * ap
}
