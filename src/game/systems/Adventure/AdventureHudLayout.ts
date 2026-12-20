import { rect, type inventoryLayout } from "./Economy/AdventureInventoryLayout"
const compactStep = 39
export function hudLayout(w: number, h: number, battle: boolean, bag?: ReturnType<typeof inventoryLayout>, shop = false) {
    const tiny = w < 620,
        narrow = w < 940,
        short = h < 480,
        stacked = bag?.stacked
    const top = narrow || bag ? 50 : 8
    const left = bag && !stacked ? (shop ? bag.shopBox.x : bag.bag.x) : battle && tiny && !bag ? w - 82 : w
    const split = battle && (tiny || (!!bag && left < 620))
    const pad = Math.min(138, h * 0.28, w * 0.27),
        edge = Math.min(26, h * 0.04)
    // Stack the boss only when the full party still fits between it and the touch controls.
    const roomBelowBoss = h - edge - pad - (top + 76 + 4 + 116 + 4)
    const column = split && left < 245 && (bag ? !(bag.compactBattle && bag.side) : roomBelowBoss >= 5 * compactStep)
    const heroWidth = Math.min(narrow || bag ? 205 : 285, (split && !column ? left * 0.47 : left) - 14)
    const hero = shop && left < 150 ? rect(7, 4, Math.min(205, w - 208), 44) : rect(7, top, heroWidth, bag ? 56 : short || narrow ? 76 : 92)
    const bossWidth = split ? (column ? left - 12 : left - heroWidth - 21) : Math.min(350, w - 2 * (heroWidth + 24))
    const boss = rect(split ? (column ? 6 : heroWidth + 14) : (w - bossWidth) / 2, top + (column ? hero.height + 4 : 0), bossWidth, column ? 116 : stacked ? 56 : 82)
    const mapRoom = column ? w - (boss.x + boss.width) - 18 : w
    const mapScale = Math.min(1, h / 700, w / 620, (h - pad - edge - 140) / 150, mapRoom / 180)
    const map = rect(w - 12 - 180 * mapScale, 138, 180 * mapScale, 150 * mapScale)
    const modal = rect(Math.max(6, (w - 920) / 2), Math.max(6, (h - 630) / 2), Math.min(920, w - 12), Math.min(630, h - 12))
    return { w, h, hero, boss, map, modal, battle, bag, move: rect(edge, h - edge - pad, pad, pad), aim: rect(w - edge - pad, h - edge - pad, pad, pad) }
}

export function partyLayout({ hero, boss, battle, bag, map, move, w, h }: ReturnType<typeof hudLayout>, count: number, activeTraits = 0) {
    const besideBoss = battle && bag?.side && boss.y === hero.y
    const top = Math.max(hero.y + hero.height, battle && !besideBoss ? boss.y + boss.height : 0) + 4
    const inspector = bag?.side && bag.info.x < 260
    const bottom = bag ? (bag.stacked ? bag.bag.y : inspector ? bag.info.y : h) : move.y
    const right = besideBoss ? boss.x : !bag ? map.x : bag.stacked ? w : bag.side && !inspector ? bag.info.x : bag.bag.x
    const available = right - hero.x - (bag ? 1 : 4)
    // Reserve trait rows and the debug button without forcing the bars into narrower columns.
    const reserve = !bag && activeTraits ? activeTraits * 25 + 32 : 0
    const space = bottom - top
    const detailed = !bag && w >= 620 && count * 75 + reserve <= space
    const step = detailed ? 75 : !bag && count * 54 + reserve <= space ? 54 : bag && available < 125 ? 48 : compactStep
    const rows = Math.max(1, Math.floor(space / step))
    // The lateral inspector can leave only one row. Use free space before the counters for overflow.
    const overflow = bag ? Math.max(0, count - rows * Math.max(1, Math.floor(available / 113))) : 0
    const columns = Math.max(1, Math.ceil((count - overflow) / rows))
    const width = Math.min(detailed ? 240 : 176, Math.floor(available / columns) - 3)
    const box = (i: number) => {
        const extra = i - (count - overflow)
        if (extra >= 0 && overflow) {
            const stride = Math.min(179, Math.floor((w - 204) / overflow))
            return rect(hero.x + extra * stride, 3, stride - 3, 45)
        }
        const height = bag && width < 125 && rows === 1 ? 45 : step - 3
        return rect(hero.x + (i % columns) * (width + 3), top + Math.floor(i / columns) * step, width, height)
    }
    return { box, next: top + Math.ceil(count / columns) * step }
}
export function mapFit(w: number, h: number, width: number, height: number) {
    const scale = Math.min((w - 24) / width, (h - 72) / height)
    return { x: (w - width * scale) / 2, y: 24 + (h - height * scale) / 2, scale }
}
