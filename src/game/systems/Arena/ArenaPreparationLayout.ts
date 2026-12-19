import { perimeter } from "./ArenaAnchors"
import type { ArenaGeometry } from "./ArenaGeometry"

export type Rect = { x: number; y: number; w: number; h: number }
export function inside(r: Rect | undefined, x: number, y: number) {
    return !!r && x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h
}
export const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })

/** Positions in projected arena pixels. The entire court maps back to world space via origin and zoom. */
export function preparationLayout(w: number, h: number, a: ArenaGeometry) {
    const side = w >= 620 && w / h >= 1.42
    const compact = h < 500
    const edge = perimeter(a)
    const wing = side ? Math.min(362, Math.max(211, w * 0.252)) : 0
    const head = side ? 6 : Math.min(75, h * 0.1)
    const yard = side ? (compact ? 48 : 86) : Math.min(392, Math.max(268, h * 0.435))
    const zoom = Math.max(0.1, Math.min(1.16, (w - 2 * wing - 12) / a.width, (h - yard - head) / a.height))
    const width = a.width * zoom,
        height = a.height * zoom
    const left = (w - width) / 2,
        right = w - left,
        top = head + (h - head - yard - height) / 2,
        bottom = top + height
    const origin = { x: a.x - w / (2 * zoom), y: edge.top - top / zoom }
    const project = (p: { x: number; y: number }) => ({ x: (p.x - origin.x) * zoom, y: (p.y - origin.y) * zoom })
    const shop = project(edge.shop),
        tavern = project(edge.tavern)
    const unit = Math.min(1.18, side ? Math.min(wing / 284, h / 525) : Math.min(w / 432, yard / 390))
    const unitH = Math.floor(110 * unit)
    const span = side ? wing - 18 : Math.min(258, w * 0.53)
    const base = side ? bottom + yard - 18 - 2 * unitH : bottom + yard - 12 - 3 * unitH
    const start = side ? right + 5 : w / 2 + Math.min(w, 540) / 2 - span - 4
    const reserveX = side ? left - wing + 13 : w / 2 - Math.min(w, 540) / 2 + 5
    const reserveW = side ? span : start - reserveX - 5
    function row(x: number, y: number, length: number, count: number) {
        return Array.from({ length: count }, (_, i) => ({
            x: x + (i * length) / count,
            y: y + (i % 2 ? 0 : -6),
            w: length / count - 1,
            h: unitH - 7,
        }))
    }
    const offers = side
        ? [...row(start, base, span, 3), ...row(start + span / 6, base + unitH, (span * 2) / 3, 2)]
        : [...row(start, base, span, 2), ...row(start, base + unitH, span, 2), ...row(start + span / 4, base + 2 * unitH, span / 2, 1)]
    const n = side ? 3 : 2
    const guests = [...row(reserveX, base + (side ? 0 : unitH), reserveW, n), ...row(reserveX, base + (side ? unitH : 2 * unitH), reserveW, n)]
    const controlsTop = project({ x: a.x, y: a.gridBounds.bottom }).y + 2
    // The fixed-size price and coin extend below the bell on short landscape screens.
    const controlsBottom = h - 6
    const flagHeight = side ? Math.min(128, controlsBottom - controlsTop, Math.max(77, zoom * 105 + yard * 0.18)) : Math.min(98, base - bottom + 24)
    const cy = side ? Math.min(controlsBottom - flagHeight * 0.4, Math.max(bottom + yard * 0.25, controlsTop + flagHeight * 0.6)) : bottom + 12
    const rw = Math.min(110, Math.max(76, width * 0.225))
    // Reserve both 96px doorways. On narrow wings slide the standard left with the bell.
    const clearance = 49 * zoom
    const bellLimit = shop.x - clearance - rw
    const fw = side ? Math.min(flagHeight * 0.78, bellLimit - 2 - (tavern.x + clearance)) : flagHeight * 0.78
    const fx = side ? Math.min(w / 2 - fw / 2, bellLimit - fw - 2) : w / 2 - fw / 2
    const fight = { x: fx, y: cy - flagHeight * 0.6, w: fw, h: flagHeight }
    const reroll = {
        x: Math.max(fight.x + fight.w + 2, Math.min(bellLimit, w / 2 + width * 0.29 - rw / 2)),
        y: cy - flagHeight * 0.57,
        w: rw,
        h: flagHeight * 0.94,
    }
    const navY = side ? base - 55 : base + unitH - 55
    const signs = [reserveX + reserveW * 0.22, reserveX + reserveW * 0.78].map((x) => ({ x: x - 21, y: navY, w: 42, h: 44 }))
    return {
        side,
        origin,
        zoom,
        left,
        right,
        top,
        bottom,
        shop,
        tavern,
        offers,
        guests,
        count: guests.length,
        fight,
        reroll,
        signs,
        w,
        h,
        unit,
        wing,
        yard,
    }
}
export type Court = ReturnType<typeof preparationLayout>
