type Stats = { attackDamage: number; abilityPower: number; maxHealth: number }
function damage(ad: number, ap: number, life = 0) {
    const percent = (value: number) => value.toLocaleString("pt-BR") + "%"
    const ratios =
        `[error.main:${percent(ad)} AD] + [info.main:${percent(ap)} AP]` + (life ? ` + [success.main:${percent(life)} da vida máxima]` : "")
    return Object.assign((s: Stats) => (ad * s.attackDamage + ap * s.abilityPower + life * s.maxHealth) / 100, { ratios })
}
export const solarDamage = {
    cut: damage(71.25, 23.75),
    heat: damage(9.5, 11.4, 0.95),
    wrath: damage(118.75, 142.5),
    seal: damage(23.75, 28.5),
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
