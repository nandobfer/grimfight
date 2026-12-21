import type { Point } from '../AdventureTypes'

export type Crossing = { end: Point; fleeing: boolean }

/** Keep the endpoint past contact so walking through a victim doesn't reverse on the first overlap. */
export function crossing(from: Point, target: Point, fleeing: boolean, stride: number, clear: (p: Point) => boolean, current?: Crossing) {
    if (current?.fleeing === fleeing && Math.hypot(current.end.x-from.x, current.end.y-from.y) > stride/8 && clear(current.end)) return current
    const angle = Math.atan2(target.y-from.y, target.x-from.x) + (fleeing ? Math.PI : 0)
    const origin = fleeing ? from : target
    for (const offset of [0, Math.PI/2, -Math.PI/2, Math.PI]) {
        const end = { x: origin.x + Math.cos(angle+offset)*stride, y: origin.y + Math.sin(angle+offset)*stride }
        if (clear(end) && Math.hypot(end.x-from.x, end.y-from.y)>stride/8) return {end,fleeing}
    }
}
