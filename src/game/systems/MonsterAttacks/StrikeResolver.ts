import type { Creature } from "../../creature/Creature"
import { during, resolveWarning } from "../Audio/CombatAudio"
import type { DamageType } from "../../ui/DamageNumbers"
import { hit, type Point, type Strike } from "./StrikeGeometry"

/** What the resolver reads from a combatant. */
export interface StrikeParticipant extends Point {
    readonly id: string
    readonly active: boolean
    readonly health: number
    readonly canBeTargeted: boolean
    readonly isInvulnerable: boolean
}

/** Whether an ability may choose this unit as its target (selection). */
export const isSelectableTarget = (unit: StrikeParticipant) => unit.active && unit.health > 0 && unit.canBeTargeted && !unit.isInvulnerable

/** Whether an announced area can still hurt this unit: untargetable units are hit, invulnerable ones are not. */
export const isStrikeVictim = (unit: StrikeParticipant) => unit.active && unit.health > 0 && !unit.isInvulnerable

/** Selectable candidates ordered from the nearest, ties broken by id. */
export function nearestTargets<T extends StrikeParticipant>(from: Point, candidates: Iterable<T>): T[] {
    const distance = (t: T) => Math.hypot(t.x - from.x, t.y - from.y)
    return [...new Set(candidates)].filter(isSelectableTarget).sort((a, b) => distance(a) - distance(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * Units inside the strike at the moment of impact, each once even where circles or lanes
 * overlap, read at their real position now.
 */
export function strikeVictims<T extends StrikeParticipant>(strike: Strike, candidates: Iterable<T>): T[] {
    return [...new Set(candidates)].filter((unit) => isStrikeVictim(unit) && hit(strike, unit))
}

/** What each mode decides about an impact; the per-victim application itself is shared. */
export interface StrikeImpactPolicy {
    type: DamageType
    /** Damage event name (defaults to the strike's). */
    name?: string
    origin?: "basic-attack"
    /** Mode filter checked with the geometry: victim rule, line of sight, cover. */
    accepts(target: Creature): boolean
    /** Damage of one victim, rolled once per victim in resolution order. */
    roll(): { value: number; crit: boolean }
    /** Highest damage a single victim takes. */
    limit?: number
    /** Stops the resolution once the caster has fallen. */
    requireCaster?: boolean
    /** Control applied after the damage (each mode checks its own validity). */
    afterHit?(target: Creature): void
}

/**
 * Applies an announced strike to every accepted unit inside it, each once, at its real position
 * now: damage through `calculateDamage`/`takeDamage` (rolled by the policy) and the strike's control.
 */
export function applyStrikeImpact(caster: Creature, strike: Strike, candidates: Iterable<Creature>, policy: StrikeImpactPolicy) {
    const limit = policy.limit ?? Infinity
    resolveWarning(caster,strike)
    for (const target of new Set(candidates)) {
        if (policy.requireCaster && (!caster.active || caster.health <= 0)) return
        if (!policy.accepts(target) || !hit(strike, target)) continue
        const damage = policy.roll()
        during(caster,{victim:target,occurrence:strike},()=>target.takeDamage(Math.min(damage.value, limit), caster, policy.type, damage.crit, true, policy.name ?? strike.name, policy.origin))
        policy.afterHit?.(target)
    }
}
