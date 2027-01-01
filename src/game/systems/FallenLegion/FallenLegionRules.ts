export const legion = {
    prepare: 400,
    advance: 450,
    distance: 192,
    push: 96,
    stun: 1000,
    fade: 250,
    reach: 80,
    radius: 7,
    step: 0.2,
    overlap: 0.25,
    ad: 0.3,
    crush: 0.5,
    health: 0.1,
}
export const shieldGrant = (u: { abilityPower: number; maxHealth: number; shield?: number }) =>
    Math.min(u.abilityPower + u.maxHealth * legion.health, Math.max(0, u.maxHealth - (u.shield ?? 0)))
export const initialRanks = (u: { baseAbilityPower: number; abilityPower: number }) =>
    2 + 2 * Math.floor(Math.max(0, (u.abilityPower - u.baseAbilityPower) / (u.baseAbilityPower * legion.step) + 1e-10))
export const stage = (left: number, total: number) =>
    left <= total * 0.25 ? 3 : left <= total * 0.5 ? 2 : left <= total * 0.75 ? 1 : 0
export const thrust = (ad: number, n = 1) => ad * legion.ad * (1 + (n - 1) * legion.overlap)
export const charge = (u: { attackDamage: number; armor: number }) => Math.max(0, u.attackDamage + u.armor)
export interface LegionFrame {
    id: number
    x: number
    y: number
    angle: number
    count: number
    elapsed: number
    age: number
    stab: number
    pulse: number
    phase: "guard" | "waiting" | "order" | "march" | "fade"
}
export interface LegionSave extends LegionFrame {
    initial: number
    left: number
    base: number
    damage: number
    hit: string[]
}
export function validFrame(s: LegionFrame) {
    return (
        !!s &&
        Number.isSafeInteger(s.id) &&
        s.id > 0 &&
        Number.isSafeInteger(s.count) &&
        s.count >= 2 &&
        s.count % 2 === 0 &&
        ["guard", "waiting", "order", "march", "fade"].includes(s.phase) &&
        [s.x, s.y, s.angle, s.elapsed, s.age, s.stab, s.pulse].every(Number.isFinite) &&
        Math.max(Math.abs(s.x), Math.abs(s.y)) <= 1e5 &&
        s.elapsed >= 0 &&
        s.elapsed <=
            (s.phase === "order" || s.phase === "waiting"
                ? legion.prepare
                : s.phase === "guard"
                  ? 0
                  : s.phase === "fade"
                    ? legion.fade
                    : legion.advance) &&
        s.age >= 0 &&
        s.stab >= 0 &&
        s.stab <= 150 &&
        s.pulse >= 0 &&
        s.pulse <= 180
    )
}
export function validSave(s: LegionSave, shield: number, ids: Set<string>) {
    return (
        validFrame(s) &&
        s.phase !== "fade" &&
        s.initial > 0 &&
        [s.initial, s.left, s.damage].every(Number.isFinite) &&
        s.damage >= 0 &&
        s.left >= 0 &&
        s.left <= Math.min(shield, s.initial) &&
        (s.phase === "guard") === s.left > 0 &&
        s.base >= 2 &&
        s.count === s.base + 2 * stage(s.left, s.initial) &&
        Array.isArray(s.hit) &&
        (s.phase === "march" || !s.hit.length) &&
        new Set(s.hit).size === s.hit.length &&
        s.hit.every((k) => ids.has(k))
    )
}
