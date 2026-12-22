import { hasSauloReachedMovementPoint } from '../../../creature/classes/SauloPoisonGas'
import type { Point } from '../AdventureTypes'

/** `fleeing` stays in the saved shape for older saves; new crossings are always `false`. */
export type Crossing = { end: Point; fleeing: boolean }

/** A crossing is still under way until Saulo reaches or passes its endpoint, and while the endpoint stays allowed. */
export function crossingOngoing(from: Point, current: Crossing | undefined, stride: number, clear: (p: Point) => boolean, previous?: Point): current is Crossing {
    return !!current && !current.fleeing && !hasSauloReachedMovementPoint(from, current.end, stride / 8, previous) && clear(current.end)
}

/** Keep the endpoint past contact so walking through a victim doesn't reverse on the first overlap. */
export function crossing(from: Point, target: Point, stride: number, clear: (p: Point) => boolean, current?: Crossing, previous?: Point): Crossing | undefined {
    if (crossingOngoing(from, current, stride, clear, previous)) return current
    const angle = Math.atan2(target.y - from.y, target.x - from.x)
    // Straight through first (a full stride, then a shorter one), then around the victim.
    for (const [offset, reach] of [[0, stride], [0, stride / 2], [Math.PI / 2, stride], [-Math.PI / 2, stride], [Math.PI, stride]]) {
        const end = { x: target.x + Math.cos(angle + offset) * reach, y: target.y + Math.sin(angle + offset) * reach }
        if (Math.hypot(end.x - from.x, end.y - from.y) > stride / 8 && clear(end)) return { end, fleeing: false }
    }
}
