export type Point = { x: number; y: number }

export type Strike = {
    dragonArt?: 'sweep' | 'blast' | 'thrust' | 'breath'
    commonSequence?: number
    landing?: Point
    preparation?: 'aegis' | 'gravity'
    aegis?: number
    solar?: boolean
    lanes?: Strike[]
    regions?: Point[][]
    kind: number
    name?: string
    spikes?: boolean
    shape?: "circles" | "cone" | "strip"
    angle: number
    origin: Point
    points: Point[]
    radius: number
    length: number
    duration: number
    remaining: number
}

export const halfCone = Math.PI / 3
// Every strike carries its own shape. Legacy saves without one are normalized from their
// pattern when the rotation resumes (`BossRotation.resume`), never from a fixed list.
export const shapeOf = (s: Strike) => s.shape ?? "circles"
const epsilon = 1e-8

// Positive on the inside of a counterclockwise convex piece.
function inward(a: Point, b: Point, p: Point) {
    const dx = b.x - a.x, dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    return length ? (dx * (p.y - a.y) - dy * (p.x - a.x)) / length : 0
}

// Positive outside. The most restrictive circle determines clearance in a union.
export function clearance(s: Strike, p: Point):number {
    if(s.lanes)return Math.min(...s.lanes.map(l=>clearance(l,p)))
    if (s.regions) {
        let gap = Infinity
        for (const poly of s.regions) {
            let side = -Infinity
            for (let i = 0; i < poly.length; i++) side = Math.max(side, -inward(poly[i], poly[(i+1)%poly.length], p))
            gap = Math.min(gap, side)
        }
        return gap
    }
    const shape = shapeOf(s)
    if (shape === "circles") {
        let gap = Infinity
        for (const c of s.points) gap = Math.min(gap, Math.hypot(p.x - c.x, p.y - c.y) - s.radius)
        return gap
    }
    const dx = p.x - s.origin.x, dy = p.y - s.origin.y
    const x = dx * Math.cos(s.angle) + dy * Math.sin(s.angle)
    const y = Math.abs(dy * Math.cos(s.angle) - dx * Math.sin(s.angle))
    return shape === "strip" ? Math.max(-x, x - s.length, y - s.radius)
        : Math.max(Math.hypot(dx, dy) - s.radius, y * Math.cos(halfCone) - x * Math.sin(halfCone))
}

export const hit = (s: Strike, p: Point) => clearance(s, p) <= epsilon

// Clip a segment against each convex region. Closed intervals include tangencies.
export function crosses(s: Strike, a: Point, b: Point):boolean {
    if(s.lanes)return s.lanes.some(l=>crosses(l,a,b))
    if (hit(s, a) || hit(s, b)) return true
    const dx = b.x - a.x, dy = b.y - a.y
    const d2 = dx * dx + dy * dy
    if (!d2) return false
    let lo = 0, hi = 1
    function touches(c: Point) {
        const t = Math.max(lo, Math.min(hi, ((c.x - a.x) * dx + (c.y - a.y) * dy) / d2))
        return Math.hypot(a.x + t * dx - c.x, a.y + t * dy - c.y) <= s.radius + epsilon
    }
    function clip(start: number, change: number) {
        if (change > 0) lo = Math.max(lo, -start / change)
        else if (change < 0) hi = Math.min(hi, -start / change)
        else if (start < -epsilon) return false
        return lo <= hi + epsilon
    }
    if (s.regions) return s.regions.some(poly => {
        lo = 0; hi = 1
        return poly.every((v,i) => {
            const w = poly[(i+1)%poly.length], start = inward(v,w,a)
            return clip(start, inward(v,w,b)-start)
        })
    })
    if (shapeOf(s) === "circles") return s.points.some(touches)
    const cos = Math.cos(s.angle), sin = Math.sin(s.angle)
    const x = (a.x - s.origin.x) * cos + (a.y - s.origin.y) * sin
    const y = (a.y - s.origin.y) * cos - (a.x - s.origin.x) * sin
    const u = dx * cos + dy * sin, v = dy * cos - dx * sin
    if (shapeOf(s) === "strip") return clip(x, u) && clip(s.length - x, -u) && clip(s.radius + y, v) && clip(s.radius - y, -v)
    const slope = Math.tan(halfCone)
    return clip(x * slope + y, u * slope + v) && clip(x * slope - y, u * slope - v) && touches(s.origin)
}

export function exits(s: Strike, p: Point, margin: number):Point[] {
    if(s.lanes)return s.lanes.flatMap(l=>exits(l,p,margin)).filter(q=>clearance(s,q)>=margin-epsilon)
    const result: Point[] = []
    const r = s.radius + margin
    function add(x: number, y: number) {
        const q = { x, y }
        if (clearance(s, q) >= margin - epsilon) result.push(q)
    }
    const shape = shapeOf(s)
    if (shape === "circles") {
        s.points.forEach((c, i) => {
            const angle = Math.atan2(p.y - c.y, p.x - c.x)
            for (let k = 0; k < 16; k++) {
                const a = angle + k * Math.PI / 8
                add(c.x + r * Math.cos(a), c.y + r * Math.sin(a))
            }
            for (let j = 0; j < i; j++) {
                const dx = s.points[j].x - c.x, dy = s.points[j].y - c.y, d = Math.hypot(dx, dy)
                if (!d || d > 2 * r) continue
                const h = Math.sqrt(r * r - d * d / 4) / d
                for (const sign of [-1, 1]) add(c.x + dx / 2 + sign * dy * h, c.y + dy / 2 - sign * dx * h)
            }
        })
    } else {
        const o = s.origin, cos = Math.cos(s.angle), sin = Math.sin(s.angle)
        const x = (p.x - o.x) * cos + (p.y - o.y) * sin, y = (p.y - o.y) * cos - (p.x - o.x) * sin
        const local = (u: number, v: number) => add(o.x + u * cos - v * sin, o.y + u * sin + v * cos)
        if (shape === "strip") {
            local(-margin, y)
            local(s.length + margin, y)
            for (const sign of [-1, 1]) {
                for (const offset of [0, -32, 32, -64, 64]) local(x + offset, sign * r)
                // Intersect the edge with both wall-parallel paths through the actor.
                // A perpendicular projection can land behind a wall in a tight corner.
                const gap = sign * r - y
                if (Math.abs(cos) > epsilon && Math.abs(gap / cos) <= s.length + 2 * r) add(p.x, p.y + gap / cos)
                if (Math.abs(sin) > epsilon && Math.abs(gap / sin) <= s.length + 2 * r) add(p.x - gap / sin, p.y)
            }
        } else {
            const angle = Math.atan2(y, x)
            local(r * Math.cos(angle), r * Math.sin(angle))
            for (let k = -6; k <= 6; k++) local(r * Math.cos(k * halfCone / 6), r * Math.sin(k * halfCone / 6))
            for (const sign of [-1, 1]) {
                const u = -Math.sin(halfCone), v = sign * Math.cos(halfCone), d = margin - x * u - y * v
                for (const offset of [0, -32, 32, -64, 64]) local(x + d * u + offset * v, y + d * v - offset * u)
            }
        }
    }
    return result
}
