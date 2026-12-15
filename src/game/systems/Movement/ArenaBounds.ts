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
 * Moves (x, y) so a body of the given radius fits inside the walls. A body larger than
 * the arena is centered on that axis.
 */
export function clampInsideArena(x: number, y: number, radius: number, bounds: ArenaBounds): { x: number; y: number } {
    const r = Math.max(0, radius)
    const clampAxis = (value: number, min: number, max: number) => (min + r > max - r ? (min + max) / 2 : Math.min(max - r, Math.max(min + r, value)))
    return { x: clampAxis(x, bounds.left, bounds.right), y: clampAxis(y, bounds.top, bounds.bottom) }
}

export function isInsideArena(x: number, y: number, bounds: ArenaBounds): boolean {
    return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
}
