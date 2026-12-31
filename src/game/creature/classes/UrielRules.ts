type Stats = { attackDamage: number; abilityPower: number; maxHealth: number }
export const solarDamage = {
    cut: (s: Stats) => 0.75 * s.attackDamage + 0.25 * s.abilityPower,
    heat: (s: Stats) => 0.1 * s.attackDamage + 0.12 * s.abilityPower + 0.01 * s.maxHealth,
    wrath: (s: Stats) => 1.25 * s.attackDamage + 1.5 * s.abilityPower,
    seal: (s: Stats) => 0.25 * s.attackDamage + 0.3 * s.abilityPower,
}
export const heatRadius = (ratio = 1) => 1.5 * ratio
export const heatPeriod = 500,
    sealPeriod = 1000,
    sealTicks = 5,
    slamMs = 500
export type SolarArea = { x: number; y: number; radius: number; id: number; damage: number; holy: number; elapsed: number }
export type SolarState = { sequence: number; attacks: number; heat: number; cast?: SolarArea; seals: SolarArea[] }
export function validSolar(s: SolarState, inside: (p: { x: number; y: number }) => boolean) {
    const count = (x: number) => Number.isSafeInteger(x) && x >= 0
    if (
        !s ||
        !count(s.sequence) ||
        !count(s.attacks) ||
        !Number.isFinite(s.heat) ||
        s.heat < 0 ||
        s.heat >= heatPeriod ||
        !Array.isArray(s.seals)
    )
        return false
    const ids = new Set<number>()
    const valid = (a: SolarArea, end: number) => {
        if (!a || !count(a.id) || !a.id || a.id > s.sequence || ids.has(a.id)) return false
        ids.add(a.id)
        return (
            [a.x, a.y, a.radius, a.elapsed, a.holy, a.damage].every(Number.isFinite) &&
            inside(a) &&
            a.radius > 0 &&
            a.holy >= 0 &&
            a.damage >= 0 &&
            a.elapsed >= 0 &&
            a.elapsed < end
        )
    }
    return (s.cast === undefined || valid(s.cast, slamMs)) && s.seals.every((a) => valid(a, sealPeriod * sealTicks))
}
