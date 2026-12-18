export const ITEM_SIZE = 32
export const EQUIPPED_SIZE = ITEM_SIZE / 2
export const ITEM_SLOT_SIZE = ITEM_SIZE + 14
export const itemPath = (key: string) => `items/${key}.png`
export const equippedX = (x: number, index: number) => x + (index - 1) * EQUIPPED_SIZE
export const equippedY = (y: number) => y - 60

// A 64px character has its origin at the feet (3/4 height). Try below
// the feet first, then beside the body, and finally above the equipment.
const gap = 4
const reach = ITEM_SIZE / 2 + gap
const side = ITEM_SIZE + reach
const below = ITEM_SIZE / 2 + reach
const above = equippedY(0) - EQUIPPED_SIZE / 2 - reach
const offsets = [[0, below], [-side, -16], [side, -16], [0, above], [-side, below], [side, below], [-side, above], [side, above]]

type Bounds = { left: number; top: number; right: number; bottom: number }

export function previewPosition(x: number, y: number, viewport: { width: number; height: number }, occupied: Bounds[],
    blocked: (x: number, y: number) => boolean) {
    for (const [dx, dy] of offsets) {
        const cx = x + dx, cy = y + dy
        const left = cx - reach, right = cx + reach, top = cy - reach, bottom = cy + reach
        if (left < 0 || top < 0 || right > viewport.width || bottom > viewport.height) continue
        if (occupied.some(b => left < b.right && right > b.left && top < b.bottom && bottom > b.top)) continue
        if (blocked(left, top) || blocked(right, top) || blocked(left, bottom) || blocked(right, bottom)) continue
        return { x: cx, y: cy }
    }
}
