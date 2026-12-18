export const TALISMAN_PERCENT = 20
export const ASCENSION_MULTIPLIER = 3
export const ASCENSION_DELAY_MS = 20_000
export const ASCENSION_SCALE = 1.5

export function initialBonus(value: number): number {
    return (value * TALISMAN_PERCENT) / 100
}

export function ascensionBonus(contribution: number): number {
    return contribution * (ASCENSION_MULTIPLIER - 1)
}

export function proportionalHealth(health: number, previousMax: number, nextMax: number): number {
    if (![health, previousMax, nextMax].every(Number.isFinite) || previousMax <= 0 || nextMax <= 0) return 0
    return Math.min(1, Math.max(0, health / previousMax)) * nextMax
}
