import type { Point, Rect } from "./AdventureTypes"
import { entryFraction, inside } from "./AdventureGeometry"

export type FlightBody = { prev: Point; position: Point; width: number; height: number; isCircle?: boolean; halfWidth?: number }

// Arcade uses the rounded halfWidth for both center offset and radius. In
// particular, both arrow variants are points even though their width is positive.
export function contactFraction(body: FlightBody, rect: Rect) {
    const { prev, position, width, height } = body
    if (!body.isCircle) return entryFraction(prev, position, rect, width, height)
    const r = body.halfWidth ?? Math.floor(width / 2)
    if (!r) return entryFraction(prev, position, rect)

    // Sweep the center against the two side strips and four rounded corners.
    const a = { x: prev.x + r, y: prev.y + r }
    const b = { x: position.x + r, y: position.y + r }
    let first = Math.min(
        entryFraction(a, b, { x: rect.x - r,y:rect.y, width: rect.width + 2 * r,height:rect.height }),
        entryFraction(a, b, { x:rect.x,width:rect.width, y: rect.y - r, height: rect.height + 2 * r }),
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
export function wallContact(body: FlightBody, walls: readonly Rect[], victim?: Rect): WallContact | undefined {
    const contact = victim ? Math.min(1, contactFraction(body, victim)) : 1
    let first = Infinity
    let surface: Rect | undefined
    for (const wall of walls) {
        const t = contactFraction(body, wall)
        if (t <= contact && t < first) {
            first = t
            surface = wall
        }
    }
    if (!surface) return
    const { prev, position, width, height } = body
    const x = prev.x + first * (position.x - prev.x)
    const y = prev.y + first * (position.y - prev.y)
    const r = body.isCircle ? body.halfWidth ?? Math.floor(width / 2) : undefined
    const hit: WallContact = {
        position: { x, y },
        impact: {
            x: Math.max(surface.x, Math.min(surface.x + surface.width, x + (r ?? width / 2))),
            y: Math.max(surface.y, Math.min(surface.y + surface.height, y + (r ?? height / 2))),
        },
    }
    if (first === 0 && inside({x:x+(r ?? width/2), y:y+(r ?? height/2)}, surface))
        hit.overlap = surface
    return hit
}

export type WallContact = { position: Point; impact: Point; overlap?: Rect }

/** Keep the FX at impact. Sight includes the endpoint, so put sound just outside the entry face. */
export function orbWallSound(hit: WallContact, body: FlightBody & {velocity?: Point}): Point {
    const {impact, overlap} = hit
    const margin = 0.01
    if (!overlap) {
        const dx = hit.position.x + body.width / 2 - impact.x
        const dy = hit.position.y + body.height / 2 - impact.y
        const fraction = margin / Math.max(margin, Math.hypot(dx, dy))
        return {x:impact.x + dx * fraction, y:impact.y + dy * fraction}
    }

    // A closing door can enclose the center before the first sweep. Trace back to entry.
    let dx = body.position.x - body.prev.x
    let dy = body.position.y - body.prev.y
    if (!dx && !dy && body.velocity) ({x:dx, y:dy} = body.velocity)
    const left = overlap.x, right = left + overlap.width
    const top = overlap.y, bottom = top + overlap.height
    if (!dx && !dy) {
        const nearest = Math.min(impact.x-left, right-impact.x, impact.y-top, bottom-impact.y)
        if (nearest === impact.x-left) dx = 1
        else if (nearest === right-impact.x) dx = -1
        else dy = nearest === impact.y-top ? 1 : -1
    }
    const tx = dx ? (impact.x - (dx > 0 ? left : right)) / dx : Infinity
    const ty = dy ? (impact.y - (dy > 0 ? top : bottom)) / dy : Infinity
    const t = Math.min(tx,ty) + margin / Math.hypot(dx,dy)
    return {x:impact.x - dx*t, y:impact.y - dy*t}
}

// Arcade writes the sprite only in postUpdate. At overlap time a slow frame
// may already have advanced through several physics steps since that sprite.
export function flightPosition(start: Point, previous: Point, current: Point): Point {
    return { x: start.x + (current.x - previous.x), y: start.y + (current.y - previous.y) }
}
