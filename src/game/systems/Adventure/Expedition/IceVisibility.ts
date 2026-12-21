import type { Obstacles } from "../AdventureGeometry"
import type { Point, Rect } from "../AdventureTypes"
import { halfCone, shapeOf, type Strike } from "./AdventureStrike"

type Plane = (p: Point) => number

// A column's shadow is the intersection of the half-planes behind its
// front faces and the wedge between the two tangent rays from the caster.
function shadow(o: Point, w: Rect) {
    const left = w.x,
        right = w.x + w.width,
        top = w.y,
        bottom = w.y + w.height
    const planes: Plane[] = []
    if (o.x < left) planes.push((p) => p.x - left)
    if (o.x > right) planes.push((p) => right - p.x)
    if (o.y < top) planes.push((p) => p.y - top)
    if (o.y > bottom) planes.push((p) => bottom - p.y)
    const corners = [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
    ]
    for (const c of corners) {
        const cross = (p: Point) => (c.x - o.x) * (p.y - o.y) - (c.y - o.y) * (p.x - o.x)
        if (corners.every((p) => cross(p) >= 0)) planes.push(cross)
        else if (corners.every((p) => cross(p) <= 0)) planes.push((p) => -cross(p))
    }
    return planes
}

function subtract(polyOriginal: Point[], planes: Plane[]) {
    let poly = polyOriginal
    const exposed: Point[][] = []
    for (const side of planes) {
        if (poly.every((p) => side(p) <= 0)) return [polyOriginal]
        const outside: Point[] = [],
            inside: Point[] = []
        let a = poly[poly.length - 1],
            da = side(a)
        for (const b of poly) {
            const db = side(b)
            if (da * db < 0) {
                const t = da / (da - db),
                    q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
                outside.push(q)
                inside.push(q)
            }
            if (db <= 0) outside.push(b)
            if (db >= 0) inside.push(b)
            a = b
            da = db
        }
        if (outside.length >= 3) exposed.push(outside)
        poly = inside
    }
    return exposed
}

function outlines(lane: Strike): Point[][] {
    const shape = shapeOf(lane)
    if (shape === 'strip') {
        const a = lane.origin,
            b = lane.points[0],
            r = lane.radius
        const x = Math.sin(lane.angle) * r,
            y = -Math.cos(lane.angle) * r
        const rect = [
            { x: a.x + x, y: a.y + y },
            { x: b.x + x, y: b.y + y },
            { x: b.x - x, y: b.y - y },
            { x: a.x - x, y: a.y - y },
        ]
        return [rect]
    }
    const arc = (center: Point, angle: number) => ({
        x: center.x + lane.radius * Math.cos(angle), y: center.y + lane.radius * Math.sin(angle),
    })
    if (shape === 'cone') return [[lane.origin, ...Array.from({length: 17}, (_,i) =>
        arc(lane.origin, lane.angle - halfCone + 2 * halfCone * i / 16))]]
    return lane.points.map(center => Array.from({length: 48}, (_,i) => arc(center, Math.PI * i / 24)))
}

// Keep analytic curves unless a wall actually cuts the outline. Every shadow
// originates at the caster, including remote circles and offset lanes.
export function clipIce(s: Strike, walls: Obstacles) {
    for (const lane of s.lanes ?? [s]) {
        const shapes = outlines(lane)
        const rect = shapes.flat()
        const xs = [s.origin.x, ...rect.map((p) => p.x)],
            ys = [s.origin.y, ...rect.map((p) => p.y)]
        const lo = { x: Math.min(...xs), y: Math.min(...ys) },
            hi = { x: Math.max(...xs), y: Math.max(...ys) }
        const near = "nearby" in walls ? walls.nearby(lo, hi) : walls
        let parts = shapes
        for (const wall of new Set(near)) {
            if (wall.x > hi.x || wall.y > hi.y || wall.x + wall.width < lo.x || wall.y + wall.height < lo.y) continue
            // A tangent is blocked too. Keep the closed edge outside hit tolerance.
            const margin = 0.00001
            const planes = shadow(s.origin, {x:wall.x-margin,y:wall.y-margin,width:wall.width+2*margin,height:wall.height+2*margin})
            parts = parts.flatMap((p) => subtract(p, planes))
        }
        lane.regions = parts.length === shapes.length && parts.every((p,i)=>p===shapes[i]) ? undefined : parts
    }
}
