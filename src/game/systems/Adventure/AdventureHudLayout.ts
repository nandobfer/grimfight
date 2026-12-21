import { rect, type inventoryLayout } from "./Economy/AdventureInventoryLayout"
import type { Rect } from "../Items/InventoryBagLayout"

type Bag = ReturnType<typeof inventoryLayout>

// One factor sizes every HUD element on phones, tablets and desktops alike.
export const hudScaleReference = 600
export const hudScaleRange = { min: 1, max: 1.3 }
export function hudScale(w: number, h: number) {
    return Math.min(hudScaleRange.max, Math.max(hudScaleRange.min, Math.min(w, h) / hudScaleReference))
}

// The party, the trait pill and the minimap step back during the boss fight.
export const hudAlpha = { secondary: 0.55, map: 0.85, battleMap: 0.5 }
export const secondaryAlpha = (battle: boolean) => (battle ? hudAlpha.secondary : 1)
export const mapAlpha = (battle: boolean) => (battle ? hudAlpha.battleMap : hudAlpha.map)

// Base measures at scale 1.
const margin = 6,
    top = 4,
    gap = 8
export const heroCard = { width: 150, height: 44 }
export const partyCard = { width: 150, height: 26, gap: 2, column: 3 }
export const traitPill = { height: 18 }
const counterWidths = [34, 28, 52],
    menuWidth = 24,
    counterHeight = 22,
    counterGap = 3
const boss = { min: 150, max: 560, share: 0.6 }
const mapSize = { width: 150, height: 125 }
const traitList = { width: 260, min: 110 }
// The chest belongs to AdventureInventoryHud and keeps its own unscaled box.
export const chestArea = (w: number) => rect(w - 84, 51, 72, 74)

const round = (r: Rect) => rect(Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height))
const right = (r: Rect) => r.x + r.width
const bottom = (r: Rect) => r.y + r.height

function inventoryPanels(bag: Bag | undefined, shop: boolean) {
    if (!bag || bag.stacked) return []
    return [bag.bag, ...(shop ? [bag.shopBox] : []), ...(bag.side ? [bag.info] : [])]
}

// Inventory panels keep fixed pixel sizes. When one starts under the hero card,
// the top strip stays above it instead of overlapping.
function scaleFor(w: number, h: number, panels: Rect[]) {
    const s = hudScale(w, h)
    const below = panels.filter((r) => r.x < (margin + heroCard.width) * s + gap * s)
    if (!below.length) return s
    const limit = (Math.min(...below.map((r) => r.y)) - 2) / (top + heroCard.height)
    return Math.max(hudScaleRange.min, Math.min(s, limit))
}

export function hudLayout(w: number, h: number, battle: boolean, bag?: Bag, shop = false) {
    const panels = inventoryPanels(bag, shop)
    const s = scaleFor(w, h, panels)
    const m = margin * s,
        g = gap * s
    const hero = rect(m, top * s, heroCard.width * s, heroCard.height * s)
    const menuSize = bag ? 0 : menuWidth * s
    const widths = counterWidths.map((x) => x * s)
    const total = widths.reduce((a, b) => a + b, 0) + counterGap * s * (widths.length - 1) + (menuSize ? counterGap * s + menuSize : 0)
    let x = w - m - total
    const counters = widths.map((width) => {
        const r = rect(x, top * s, width, counterHeight * s)
        x += width + counterGap * s
        return r
    })
    const menu = menuSize ? rect(x, top * s, menuSize, counterHeight * s) : undefined
    const strip = rect(counters[0].x, top * s, total, counterHeight * s)
    // The boss bar sits below the counters and ends with the hero card.
    const bossY = bottom(strip) + 2 * s,
        bossHeight = bottom(hero) - bossY
    const left = right(hero) + g
    const limit = Math.min(w - m, ...panels.filter((r) => r.y < bottom(hero)).map((r) => r.x - g))
    const widest = Math.min(w * boss.share, boss.max)
    const centered = Math.min(widest, 2 * (w / 2 - left), 2 * (limit - w / 2))
    let bossBox: Rect
    if (centered >= boss.min * s) bossBox = rect((w - centered) / 2, bossY, centered, bossHeight)
    else {
        // Narrow portraits: centre the bar in the free band beside the hero.
        const width = Math.max(0, Math.min(widest, limit - left))
        bossBox = rect(left + (limit - left - width) / 2, bossY, width, bossHeight)
    }
    const edge = Math.min(26, h * 0.04)
    const pad = Math.min(138, h * 0.28, w * 0.27)
    const move = rect(edge, h - edge - pad, pad, pad),
        aim = rect(w - edge - pad, h - edge - pad, pad, pad)
    const chest = chestArea(w)
    const mapTop = bottom(chest) + 4
    const fit = Math.max(0, Math.min(s, (aim.y - g - mapTop) / mapSize.height, (w - 12 - left) / mapSize.width))
    const map = rect(w - 12 - mapSize.width * fit, mapTop, mapSize.width * fit, mapSize.height * fit)
    const modal = rect(Math.max(6, (w - 920) / 2), Math.max(6, (h - 630) / 2), Math.min(920, w - 12), Math.min(630, h - 12))
    return { w, h, s, hero, boss: bossBox, counters, menu, strip, chest, map, modal, battle, bag, move, aim }
}
export type HudLayout = ReturnType<typeof hudLayout>

// A resource row shows its numbers above a thin bar.
export function resourceRow(r: Rect) {
    const thickness = Math.max(2, Math.round(r.height / 5))
    return { bar: rect(r.x, r.y + r.height - thickness, r.width, thickness), textY: r.y + (r.height - thickness) / 2 }
}

export function heroParts(hero: Rect, s: number) {
    const size = hero.height - 8 * s
    const portrait = rect(hero.x + 4 * s, hero.y + 4 * s, size, size)
    const x = right(portrait) + 5 * s,
        width = right(hero) - 5 * s - x
    return {
        portrait: round(portrait),
        health: round(rect(x, hero.y + 3 * s, width, 14 * s)),
        mana: round(rect(x, hero.y + 17 * s, width, 14 * s)),
        xp: round(rect(x, bottom(hero) - 8 * s, width, 3 * s)),
    }
}

// Cards narrowed by an open bag give the portrait's room to the numbers; the hint keeps the name.
export function cardParts(box: Rect, s: number) {
    const size = box.height - 5 * s
    const portrait = box.width < partyCard.width * s ? undefined : rect(box.x + 3 * s, box.y + 2.5 * s, size, size)
    const x = portrait ? right(portrait) + 4 * s : box.x + 4 * s,
        width = right(box) - 4 * s - x
    return { portrait, health: rect(x, box.y + s, width, 12 * s), mana: rect(x, box.y + 13 * s, width, 12 * s) }
}

export function bossParts(box: Rect, s: number) {
    return { name: { x: box.x + box.width / 2, y: box.y + 5 * s }, bar: rect(box.x, box.y + 11 * s, box.width, 5 * s) }
}

export function victoryLayout({ w, h, move, aim }: HudLayout, touch = false) {
    // Reserve the desktop interaction target first. Touch uses a floating button.
    const buttonY = Math.max(h - 56, Math.ceil(move.y) + 30)
    const buttonHeight = Math.min(40, h - buttonY - 2)
    const end = touch ? h - 2 : buttonY
    const beside = end - move.y < 56
    const width = beside ? w - 138 : Math.max(148, aim.x - (move.x + move.width) - 12)
    const lines = width >= 390 ? 1 : 2
    return { width, lines, buttonY, buttonHeight, beside, y: Math.round((move.y + end) / 2) }
}

// Fixed-size cards fill a column under the hero, then the next column.
export function partyLayout({ s, hero, bag, map, chest, move, w, h }: HudLayout, count: number) {
    const height = partyCard.height * s,
        step = (partyCard.height + partyCard.gap) * s
    const first = bottom(hero) + 3 * s
    const inspector = bag?.side && bag.info.x < 260
    const last = bag ? (bag.stacked ? bag.bag.y : inspector ? bag.info.y : h) - 2 * s : move.y - (traitPill.height + 3) * s
    const edge = !bag ? Math.min(map.x, chest.x) : bag.stacked ? w : bag.side && !inspector ? bag.info.x : bag.bag.x
    // Only a bag opened beside a short screen narrows the cards.
    const width = Math.min(partyCard.width * s, edge - hero.x - partyCard.column * s),
        stride = width + partyCard.column * s
    const rows = Math.max(1, Math.floor((last - first + partyCard.gap * s) / step))
    const columns = Math.max(1, Math.floor((edge - hero.x - 4 * s + partyCard.column * s) / stride))
    const box = (i: number) => rect(hero.x + Math.floor(i / rows) * stride, first + (i % rows) * step, width, height)
    return { box, capacity: rows * columns, next: first + Math.min(count, rows) * step }
}

export function traitLayout({ s, hero }: HudLayout, next: number) {
    const pill = rect(hero.x, next + s, partyCard.width * s, traitPill.height * s)
    return { pill, debugY: bottom(pill) + 4 * s }
}

// The expanded list opens below the pill, or over the party when the space below is short.
// It stays left of the bag and the minimap, so its controls never fall on the map's tap zone.
export function traitPanel({ s, hero, chest, map, move }: HudLayout, pill: Rect) {
    const width = Math.min(traitList.width * s, Math.min(chest.x, map.x) - gap * s - pill.x)
    const belowTop = bottom(pill) + 4 * s
    const below = rect(pill.x, belowTop, width, move.y - 4 * s - belowTop)
    const aboveTop = bottom(hero) + 4 * s
    const above = rect(pill.x, aboveTop, width, pill.y - 4 * s - aboveTop)
    return below.height >= traitList.min * s || below.height >= above.height ? below : above
}

// Text area inside the expanded list, leaving room for the title and, with several pages, the pager.
export function traitListArea(panel: Rect, s: number, pager: boolean) {
    return rect(panel.x + 8 * s, panel.y + 26 * s, panel.width - 16 * s, panel.height - (pager ? 50 : 32) * s)
}

// Panels the open bag draws over the HUD (bag, inspector and, with the shop, the shop box).
export function bagPanels({ bag }: HudLayout, shop: boolean) {
    return bag ? [bag.bag, bag.info, ...(shop ? [bag.shopBox] : [])] : []
}

// Centre for a brief alert: the preferred point when it is free, otherwise the nearest free spot,
// searching rows by distance and, in each row, columns by distance. Falls back to the preferred point.
export function alertSpot(w: number, h: number, width: number, height: number, preferred: { x: number; y: number }, obstacles: readonly Rect[], last?: { x: number; y: number }) {
    const free = (x: number, y: number) => {
        const l = x - width / 2,
            t = y - height / 2
        if (l < 2 || t < 2 || l + width > w - 2 || t + height > h - 2) return false
        for (const o of obstacles) if (l < right(o) && o.x < l + width && t < bottom(o) && o.y < t + height) return false
        return true
    }
    if (last && free(last.x, last.y)) return last
    const rowStep = 6,
        columnStep = 12
    for (let d = 0; d <= h; d += rowStep)
        for (const y of d ? [preferred.y - d, preferred.y + d] : [preferred.y])
            for (let e = 0; e <= w / 2; e += columnStep)
                for (const x of e ? [preferred.x - e, preferred.x + e] : [preferred.x]) if (free(x, y)) return { x, y }
    return preferred
}

export function mapFit(w: number, h: number, width: number, height: number) {
    const scale = Math.min((w - 24) / width, (h - 72) / height)
    return { x: (w - width * scale) / 2, y: 24 + (h - height * scale) / 2, scale }
}
