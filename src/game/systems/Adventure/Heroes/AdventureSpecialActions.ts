import { hasSauloReachedMovementPoint } from '../../../creature/classes/SauloPoisonGas'
import type { Point } from '../AdventureTypes'

/**
 * `fleeing` stays in the saved shape for older saves; new crossings are always `false`.
 * `past` is how far beyond the victim the endpoint lies, `passed` whether Saulo has already gone by it;
 * both are absent in older saves.
 */
export type Crossing = { end: Point; fleeing: boolean; past?: number; passed?: boolean }

/** Arrival tolerance: never so loose that Saulo stops short of a victim with little room behind it. */
export function arrival(current: Crossing, stride: number): number {
    return Math.min(stride / 8, (current.past ?? stride) / 2)
}

/** A crossing is still under way until Saulo reaches or passes its endpoint, and while the endpoint stays allowed. */
export function crossingOngoing(from: Point, current: Crossing | undefined, stride: number, clear: (p: Point) => boolean, previous?: Point): current is Crossing {
    return !!current && !current.fleeing && !hasSauloReachedMovementPoint(from, current.end, arrival(current, stride), previous) && clear(current.end)
}

/** Closest distance from `p` to the segment `a`→`b`. */
export function segmentGap(a: Point, b: Point, p: Point): number {
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy
    const t = d2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d2)) : 0
    return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y)
}

/** The step `a`→`b` went by the victim: it came within `radius` and the victim is no longer ahead of `b`. */
export function passedBy(a: Point, b: Point, victim: Point, radius: number): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy
    if (d2 && ((victim.x - a.x) * dx + (victim.y - a.y) * dy) / d2 > 1) return false
    return segmentGap(a, b, victim) <= radius
}

/** Reaches tried straight past the victim, longest first, down to a few pixels when a wall is right behind it. */
const throughReaches = [1, 3 / 4, 1 / 2, 1 / 4, 1 / 8]
/** Shortest gap past the victim still searched, as a fraction of the stride: far below a pixel. */
const minimumReach = 1e-9

/**
 * Keep the endpoint past contact so walking through a victim doesn't reverse on the first overlap.
 * Only points past or beside the victim count: a point back on Saulo's own side is a retreat, not a crossing.
 */
export function crossing(from: Point, target: Point, stride: number, clear: (p: Point) => boolean, current?: Crossing, previous?: Point): Crossing | undefined {
    if (crossingOngoing(from, current, stride, clear, previous)) return current
    // Standing right on the victim gives no heading: turn back the way Saulo came.
    const back = previous && Math.hypot(previous.x - from.x, previous.y - from.y) > 1e-6 ? previous : undefined
    const angle = Math.hypot(target.x - from.x, target.y - from.y) > 1e-6 ? Math.atan2(target.y - from.y, target.x - from.x)
        : back ? Math.atan2(back.y - from.y, back.x - from.x) : 0
    const at = (offset: number, reach: number) => ({ x: target.x + Math.cos(angle + offset) * reach, y: target.y + Math.sin(angle + offset) * reach })
    const accept = (offset: number, reach: number): Crossing | undefined => {
        const end = at(offset, reach)
        const plan: Crossing = { end, fleeing: false, past: reach }
        if (Math.hypot(end.x - from.x, end.y - from.y) > arrival(plan, stride) && clear(end)) return plan
    }
    for (const k of throughReaches) {
        const plan = accept(0, stride * k)
        if (plan) return plan
    }
    // The wall is closer than the shortest step: halve until a free point appears, however short the gap,
    // then push it toward the wall so the endpoint uses the room that is there.
    let free = 0, blocked = stride * throughReaches[throughReaches.length - 1]
    for (let reach = blocked / 2; reach > stride * minimumReach; reach /= 2) {
        if (clear(at(0, reach))) {
            free = reach
            break
        }
        blocked = reach
    }
    for (let i = 0; free > 0 && i < 8; i++) {
        const mid = (free + blocked) / 2
        if (clear(at(0, mid))) free = mid
        else blocked = mid
    }
    const sliver = free > 0 ? accept(0, free) : undefined
    if (sliver) return sliver
    for (const offset of [Math.PI / 2, -Math.PI / 2]) {
        const plan = accept(offset, stride)
        if (plan) return plan
    }
}
