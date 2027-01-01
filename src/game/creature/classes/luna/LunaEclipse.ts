import type { Creature } from "../../Creature"
export const radius = 2.5 * 64
export function inEclipse(x: number, y: number, angle: number) {
    return x * x + y * y <= radius * radius && x * Math.cos(angle) + y * Math.sin(angle) >= -1e-8
}
export function sameEncounter(u: Creature, t: Creature) {
    const source = u.control?.encounterId
    const target = (t.master ?? t).control?.encounterId
    return u.scene === t.scene && (!source || !target || source === target)
}
export function wounded(caster: Creature, allies: Creature[]) {
    let best: Creature | undefined
    for (const a of allies) {
        if (!a.active || a.health <= 0 || a.health >= a.maxHealth || !sameEncounter(caster, a)) continue
        if (
            !best ||
            a.health * best.maxHealth < best.health * a.maxHealth ||
            (a.health * best.maxHealth === best.health * a.maxHealth && a.id < best.id)
        )
            best = a
    }
    return best
}
