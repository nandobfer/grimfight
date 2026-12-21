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
