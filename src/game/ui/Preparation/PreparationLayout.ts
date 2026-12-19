export type Rect = { x: number; y: number; w: number; h: number }
export function counterParts({ x, y, w, h }: Rect) {
    const handle = { x: x + w - 41, y: y + h - 54, w: 41, h: 40 }
    const slot = (w - handle.w - 12) / 5
    return { handle, offers: Array.from({ length: 5 }, (_, i) => ({ x: x + 6 + i * slot, y, w: slot, h })) }
}
export function inside(r: Rect | undefined, x: number, y: number) {
    return !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
}
export function preparationLayout(w: number, h: number, store: boolean, bench: boolean, active = true, arena?: { width: number; height: number }) {
    const side = w >= h * 1.4 && w >= 640
    const compact = h < 500
    const row = compact ? 88 : Math.min(146, Math.round(w / 5 + 39))
    const width = Math.min(w, compact ? w * 0.63 : 820)
    const available = h - (active && store ? row : 0) - (active && !side ? 52 + (bench ? row : 0) : 0)
    const counter = active && store ? { x: (w - width) / 2, y: h - row, w: width, h: row } : undefined
    const zoom = arena ? Math.min(1, w / (arena.width + 40), available / arena.height) : 1
    const radius = arena ? (arena.width * zoom) / 2 : w * 0.28
    const rail = Math.min(166, w * 0.18, w / 2 - radius - 12)
    const margin = Math.max(6, w / 2 - radius - rail - 18)
    const bottom = arena ? Math.min(available, (h + arena.height * zoom) / 2) : available
    const roster =
        active && bench
            ? side
                ? { x: margin, y: h * 0.21, w: rail, h: bottom - h * 0.21 - 4 }
                : { x: (w - width) / 2, y: available, w: width, h: row }
            : undefined
    const count = side ? Math.max(1, Math.floor(((roster?.h ?? 0) - 56) / 100)) : Math.max(1, Math.floor((width - 60) / 78))
    const bw = side ? rail : 134,
        bh = compact ? 42 : 50
    const fight = { x: side ? w - rail - margin : w / 2 + 6, y: side ? bottom - 2 * bh - 10 : available + (bench ? row : 0), w: bw, h: bh }
    const reroll = { ...fight, x: side ? fight.x : w / 2 - 6 - bw, y: side ? fight.y + bh + 2 : fight.y }
    return { side, available, counter, roster, count, fight, reroll }
}
