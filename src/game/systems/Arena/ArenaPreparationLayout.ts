import { perimeter } from "./ArenaAnchors"
import type { ArenaGeometry } from "./ArenaGeometry"

export type Rect = { x: number; y: number; w: number; h: number }
export type PlaceRect = Rect & { size: number; foot: number; shadow: number }
const COURTYARD_HEIGHT_SCALE = 0.5
const COURTYARD_CHARACTER_SCALE = 0.5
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
    const reference = side ? (compact ? 48 : 86) : Math.min(392, Math.max(268, h * 0.435))
    const yard = reference * COURTYARD_HEIGHT_SCALE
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
    // Use the original pitch for the rig scale, independently of the new touch grid.
    const unit = Math.min(1.18, side ? Math.min(wing / 284, h / 525) : Math.min(w / 432, reference / 390))
    const unitH = Math.floor(110 * unit)
    const span = side ? wing - 18 : Math.min(258, w * 0.53)
    const start = side ? right + 5 : w / 2 + Math.min(w, 540) / 2 - span - 4
    const reserveX = side ? left - wing + 13 : w / 2 - Math.min(w, 540) / 2 + 5
    const reserveW = side ? span : start - reserveX - 5
    const floorTop = side ? bottom + yard - (92 + 2 * unitH) * COURTYARD_HEIGHT_SCALE : bottom - 7
    const pitch = side ? Math.max(32, unitH * COURTYARD_HEIGHT_SCALE) : Math.min(76, (yard - 32) / 2)
    const base = bottom + yard - 5 - 2 * pitch
    function row(x: number, y: number, length: number, count: number, referenceWidth: number): PlaceRect[] {
        const size = Math.max(1, Math.min(referenceWidth * 1.08, (unitH - 34) * 1.24) * COURTYARD_CHARACTER_SCALE)
        return Array.from({ length: count }, (_, i) => ({
            x: x + (i * length) / count,
            y,
            w: length / count - 1,
            h: pitch - 1,
            size,
            foot: y + pitch - (pitch < 40 ? 23 : 26),
            shadow: referenceWidth * COURTYARD_CHARACTER_SCALE,
        }))
    }
    const offerWidth = span / (side ? 3 : 2) - 1
    const offers = [...row(start, base, span, 3, offerWidth), ...row(start + span / 6, base + pitch, (2 * span) / 3, 2, offerWidth)]
    const n = side ? 3 : 2
    const reserveWidth = reserveW / n - 1
    const guests = [...row(reserveX, base, reserveW, n, reserveWidth), ...row(reserveX, base + pitch, reserveW, n, reserveWidth)]
    const market = { x: start, y: base, w: span - 1, h: 2 * pitch - 1 }
    const reserve = { ...market, x: reserveX, w: reserveW - 1 }
    const controlsTop = project({ x: a.x, y: a.gridBounds.bottom }).y + 2
    // The fixed-size price and coin extend below the bell on short landscape screens.
    const controlsBottom = side ? h - 6 : base - 7
    const flagHeight = Math.min(side ? 112 : 76, controlsBottom - controlsTop, Math.max(65, zoom * 105 + yard * 0.18))
    const cy = Math.min(controlsBottom - flagHeight * 0.4, Math.max(bottom, controlsTop + flagHeight * 0.6))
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
    const navH = side ? Math.min(38, base - floorTop) : Math.min(38, base - bottom)
    const navRight = side ? reserveX + reserveW : Math.min(reserveX + reserveW, fx - 2)
    const signs = [reserveX + 8, navRight - 44].map((x) => ({ x, y: base - navH, w: 42, h: navH }))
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
        floorTop,
        market,
        reserve,
    }
}
export type Court = ReturnType<typeof preparationLayout>
