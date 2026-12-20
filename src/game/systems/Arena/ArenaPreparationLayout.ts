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
    // In shallow windows the old vertical pitch barely covers the two lines of text.
    const low = side && h < 360
    const singleRow = low && h < 235
    const singleReserveRow = low && h < 200
    const edge = perimeter(a)
    const wing = side ? Math.min(362, Math.max(211, w * 0.252)) : 0
    const head = side ? 6 : Math.min(75, h * 0.1)
    const reference = side ? (compact ? 48 : 86) : Math.min(392, Math.max(268, h * 0.435))
    const header = singleRow ? Math.max(18, Math.min(25, h - 122)) : 26
    const yard = reference * COURTYARD_HEIGHT_SCALE + (side ? 0 : 2 * header)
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
    const floorWidth = singleRow ? Math.min(362, left - 2) : wing
    const span = side ? floorWidth - 18 : Math.min(258, w * 0.53)
    const start = side ? right + 5 : w / 2 + Math.min(w, 540) / 2 - span - 4
    const reserveX = side ? left - floorWidth + 13 : w / 2 - Math.min(w, 540) / 2 + 5
    const reserveW = side ? span : start - reserveX - 5
    const pitch = low ? 52 : side ? unitH * COURTYARD_HEIGHT_SCALE : Math.min(76, (yard - 2 * header - 32) / 2)
    const rows = singleRow ? 1 : 2
    const reserveRows = singleReserveRow ? 1 : 2
    const base = bottom + yard - 5 - reserveRows * pitch
    const offerPitch = singleRow ? 47 : Math.max(49, side ? pitch + (low ? 0 : 6) : Math.min(61, pitch))
    const marketTop = bottom + yard - 5 - rows * (offerPitch + header)
    const floorTop = side ? Math.max(0, Math.min(marketTop - (singleRow ? 42 : 16), base - 38)) : bottom - 7
    function row(x: number, y: number, length: number, count: number, referenceWidth: number): PlaceRect[] {
        const size = low ? 36 : Math.min(referenceWidth * 1.08, (unitH - 34) * 1.24) * COURTYARD_CHARACTER_SCALE
        return Array.from({ length: count }, (_, i) => ({
            x: x + (i * length) / count,
            y,
            w: length / count - 1,
            h: pitch - 1,
            size,
            foot: y + pitch - (low || pitch < 40 ? 23 : 26),
            shadow: referenceWidth * COURTYARD_CHARACTER_SCALE,
        }))
    }
    const offerWidth = span / (singleRow ? 5 : side ? 3 : 2) - 1
    const first = marketTop + header
    const offers = singleRow
        ? row(start, first, span, 5, offerWidth)
        : [...row(start, first, span, 3, offerWidth), ...row(start + span / 6, first + offerPitch + header, (2 * span) / 3, 2, offerWidth)]
    const details = offers.map(r => {
        r.h = offerPitch - 1
        if (singleRow) r.size = 32
        r.foot = r.y + offerPitch - (low || pitch < 40 ? 23 : 26)
        const width = Math.min(r.w, 75)
        return { x: r.x + r.w - width, y: r.y - header, w: width, h: header }
    })
    const n = singleReserveRow ? 4 : side ? 3 : 2
    const reserveWidth = reserveW / n - 1
    const guests = row(reserveX, base, reserveW, n, reserveWidth)
    if (!singleReserveRow) guests.push(...row(reserveX, base + pitch, reserveW, n, reserveWidth))
    const market = { x: start, y: marketTop, w: span - 1, h: rows * (offerPitch + header) - 1 }
    const reserve = { x: reserveX, y: base, w: reserveW - 1, h: reserveRows * pitch - 1 }
    const controlsTop = project({ x: a.x, y: a.gridBounds.bottom }).y + 2
    // The fixed-size price and coin extend below the bell on short landscape screens.
    const controlsBottom = side ? h - 6 : marketTop - 7
    const flagHeight = Math.min(side ? 112 : 76, controlsBottom - controlsTop, Math.max(65, zoom * 105 + yard * 0.18))
    const cy = Math.min(controlsBottom - flagHeight * 0.4, Math.max(bottom, controlsTop + flagHeight * 0.6))
    const rw = Math.min(110, Math.max(76, width * 0.225))
    // Reserve both 96px doorways. On narrow wings slide the standard left with the bell.
    const clearance = 49 * zoom
    const bellLimit = shop.x - clearance - rw
    const paired = side && !singleRow
    const fw = singleRow ? 44 : paired ? Math.min(flagHeight * 0.78, bellLimit - 2 - (tavern.x + clearance)) : flagHeight * 0.78
    const fx = paired ? Math.min(w / 2 - fw / 2, bellLimit - fw - 2) : w / 2 - fw / 2
    const fight = { x: fx, y: cy - flagHeight * 0.6, w: fw, h: flagHeight }
    // Move the bell above the recruits when the doorways leave too little horizontal room.
    const reroll = singleRow
        ? { x: start, y: marketTop - 42, w: rw, h: 36 }
        : {
              x: Math.max(fight.x + fight.w + 2, Math.min(bellLimit, w / 2 + width * 0.29 - rw / 2)),
              y: cy - flagHeight * 0.57,
              w: rw,
              h: flagHeight * 0.94,
          }
    const navH = side ? Math.min(38, base - floorTop) : Math.min(38, base - bottom)
    const navRight = side ? reserveX + reserveW : Math.min(reserveX + reserveW, fx - 2)
    const signs = [low ? navRight - 92 : reserveX + 8, navRight - 44].map((x) => ({ x, y: base - navH, w: 42, h: navH }))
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
        details,
        guests,
        count: guests.length,
        fight,
        reroll,
        signs,
        w,
        h,
        unit,
        wing: floorWidth,
        yard,
        floorTop,
        market,
        reserve,
    }
}
export type Court = ReturnType<typeof preparationLayout>
