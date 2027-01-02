/**
 * Inner limits of the arena walls (Phaser-free): the area a body can stand in.
 */
export interface ArenaBounds {
    left: number
    top: number
    right: number
    bottom: number
}

/**
 * How far a physics body reaches from its game object's position on each side (px). A
 * sprite's position is its origin, not the body center: with origin (0.5, 0.75) the body
 * reaches three quarters of its height above the position and one quarter below.
 */
export interface BodyExtents {
    left: number
    right: number
    top: number
    bottom: number
}

export interface BodyExtentsSource {
    originX: number
    originY: number
    /** Unscaled frame size. */
    width: number
    height: number
    scaleX: number
    scaleY: number
    /** Arcade body: unscaled size and offset from the frame's top-left corner. */
    body?: { sourceWidth?: number; sourceHeight?: number; offset?: { x: number; y: number } } | null
}

/**
 * Extents of an Arcade body around its game object for the given scale, following
 * Arcade's own placement: body top-left = position + scale × (offset − origin × frame size),
 * body size = source size × scale.
 */
export function bodyExtentsOf(source: BodyExtentsSource): BodyExtents {
    const scaleX = Math.abs(source.scaleX) || 1
    const scaleY = Math.abs(source.scaleY) || 1
    const width = (source.body?.sourceWidth ?? source.width) * scaleX
    const height = (source.body?.sourceHeight ?? source.height) * scaleY
    const left = scaleX * (source.originX * source.width - (source.body?.offset?.x ?? 0))
    const top = scaleY * (source.originY * source.height - (source.body?.offset?.y ?? 0))
    return { left, right: width - left, top, bottom: height - top }
}

/**
 * Moves (x, y) so the body with these extents fits inside the walls. A body larger than
 * the arena on an axis is centered on it.
 */
export function clampBodyInsideArena(x: number, y: number, extents: BodyExtents, bounds: ArenaBounds): { x: number; y: number } {
    const clampAxis = (value: number, min: number, max: number) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value)))
    return {
        x: clampAxis(x, bounds.left + extents.left, bounds.right - extents.right),
        y: clampAxis(y, bounds.top + extents.top, bounds.bottom - extents.bottom),
    }
}

/** Same as `clampBodyInsideArena` for a body centered on its position. */
export function clampInsideArena(x: number, y: number, radius: number, bounds: ArenaBounds): { x: number; y: number } {
    const r = Math.max(0, radius)
    return clampBodyInsideArena(x, y, { left: r, right: r, top: r, bottom: r }, bounds)
}

export function isInsideArena(x: number, y: number, bounds: ArenaBounds): boolean {
    return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
}

/** Expand obstacles by the asymmetrical body footprint. A nearest free point is
 * either the original projection, an edge projection, or an edge intersection. */
export function spawnPoint(x: number, y: number, e: BodyExtents, b: ArenaBounds, obstacles: readonly ArenaBounds[] = []) {
    if (b.right - b.left < e.left + e.right || b.bottom - b.top < e.top + e.bottom) return null
    const origin = clampBodyInsideArena(x, y, e, b)
    if (!obstacles.length) return origin
    const blocked = obstacles.map((o) => ({ left: o.left - e.right, right: o.right + e.left, top: o.top - e.bottom, bottom: o.bottom + e.top }))
    if (!blocked.some(o => origin.x > o.left && origin.x < o.right && origin.y > o.top && origin.y < o.bottom)) return origin
    let best: typeof origin | null = null,
        distance = Infinity
    for (const px of [origin.x, ...blocked.flatMap((o) => [o.left, o.right])]) {
        for (const py of [origin.y, ...blocked.flatMap((o) => [o.top, o.bottom])]) {
            const p = clampBodyInsideArena(px, py, e, b)
            if (blocked.some((o) => p.x > o.left && p.x < o.right && p.y > o.top && p.y < o.bottom)) continue
            const d = Math.hypot(p.x - x, p.y - y)
            if (d < distance) {
                distance = d
                best = p
            }
        }
    }
    return best
}
