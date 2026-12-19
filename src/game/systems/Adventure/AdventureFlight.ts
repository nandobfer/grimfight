import type { Point, Rect } from "./AdventureTypes"
import { entryFraction } from "./AdventureGeometry"

export type FlightBody = { prev: Point; position: Point; width: number; height: number; isCircle?: boolean; halfWidth?: number }

// Arcade uses the rounded halfWidth for both center offset and radius. In
// particular, both arrow variants are points even though their width is positive.
function contactFraction(body: FlightBody, rect: Rect) {
    const { prev, position, width, height } = body
    if (!body.isCircle) return entryFraction(prev, position, rect, width, height)
    const r = body.halfWidth ?? Math.floor(width / 2)
    if (!r) return entryFraction(prev, position, rect)

    // Sweep the center against the two side strips and four rounded corners.
    const a = { x: prev.x + r, y: prev.y + r }
    const b = { x: position.x + r, y: position.y + r }
    let first = Math.min(
        entryFraction(a, b, { ...rect, x: rect.x - r, width: rect.width + 2 * r }),
        entryFraction(a, b, { ...rect, y: rect.y - r, height: rect.height + 2 * r }),
    )
    const dx = b.x - a.x, dy = b.y - a.y
    const lengthSquared = dx * dx + dy * dy
    for (const x of [rect.x, rect.x + rect.width]) {
        for (const y of [rect.y, rect.y + rect.height]) {
            const ox = a.x - x, oy = a.y - y
            const gap = ox * ox + oy * oy - r * r
            if (gap <= 0) return 0
            const dot = ox * dx + oy * dy
            const discriminant = dot * dot - lengthSquared * gap
            if (dot >= 0 || discriminant < 0) continue
            const t = (-dot - Math.sqrt(discriminant)) / lengthSquared
            if (t <= 1) first = Math.min(first, t)
        }
    }
    return first
}

// Earlier substeps have already passed worldstep. A tie belongs to the wall.
export function clearFlight(body: FlightBody, walls: readonly Rect[], victim?: Rect) {
    const contact = victim ? Math.min(1, contactFraction(body, victim)) : 1
    return !walls.some(wall => contactFraction(body, wall) <= contact)
}

// Arcade writes the sprite only in postUpdate. At overlap time a slow frame
// may already have advanced through several physics steps since that sprite.
export function flightPosition(start: Point, previous: Point, current: Point): Point {
    return { x: start.x + (current.x - previous.x), y: start.y + (current.y - previous.y) }
}
