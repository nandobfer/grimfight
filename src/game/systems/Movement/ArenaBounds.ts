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
