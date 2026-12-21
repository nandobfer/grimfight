import { rect, type inventoryLayout } from "./Economy/AdventureInventoryLayout"
const compactStep = 39
const stackedStep = 46 // 45 px card plus a gap between rows
export function hudLayout(w: number, h: number, battle: boolean, bag?: ReturnType<typeof inventoryLayout>, shop = false) {
    const tiny = w < 620,
        narrow = w < 940 || (battle && w < 1080),
        short = h < 480,
        stacked = bag?.stacked
    const top = narrow || bag ? 50 : 8
    const left = bag && !stacked ? (shop ? bag.shopBox.x : bag.bag.x) : battle && tiny && !bag ? w - 82 : w
    const split = battle && (tiny || (!!bag && left < 620))
    const edge = Math.min(26, h * 0.04)
    // Reserve space for the party and initial action anchor. Touch origins are independent.
    const normalPad = Math.min(138, h * 0.28, w * 0.27)
    // On short phones reserve three rows for five allies before sizing the controls.
    // Use the existing short header first; keep the full pad whenever possible.
    const partyHeight = 3 * stackedStep
    const threeColumns = 7 + 3 * (125 + 3) + 4 + 180 * Math.min(1, h / 700, w / 620) + 12
    const narrowParty = !bag && w < threeColumns
    const compactHeader = narrowParty && h - edge - normalPad < top + 82 + 4 + partyHeight
    const pad = compactHeader ? Math.min(normalPad, Math.max(48, h - edge - top - 56 - 4 - partyHeight)) : normalPad
    // Stack the boss only when the full party still fits between it and the touch controls.
    const roomBelowBoss = h - edge - pad - (top + 76 + 4 + 116 + 4)
    const column = split && left < 245 && (bag ? !(bag.compactBattle && bag.side) : roomBelowBoss >= 5 * compactStep)
    const heroWidth = Math.min(narrow || bag ? 205 : 285, (split && !column ? left * 0.47 : left) - 14)
    const hero = shop && left < 150 ? rect(7, 4, Math.min(205, w - 208), 44) : rect(7, top, heroWidth, bag || compactHeader ? 56 : short || narrow ? 76 : 92)
    const headerLimit = bag ? 350 : narrow ? 500 : Math.min(500, w - 2 * 360)
    const bossWidth = split ? (column ? left - 12 : left - heroWidth - 21) : Math.min(headerLimit, w - 2 * (heroWidth + 24))
    const boss = rect(split ? (column ? 6 : heroWidth + 14) : (w - bossWidth) / 2, top + (column ? hero.height + 4 : 0), bossWidth, column ? 116 : stacked || compactHeader ? 56 : 82)
    const mapRoom = column ? w - (boss.x + boss.width) - 18 : w
    // Keep the three compact trait rows clear of the reduced party header and controls.
    const mapY = compactHeader ? 126 : 138
    const mapGap = narrowParty ? 4 + 3 * 21 : 2
    const mapScale = Math.min(1, h / 700, w / 620, (h - pad - edge - mapY - mapGap) / 150, mapRoom / 180)
    const map = rect(w - 12 - 180 * mapScale, mapY, 180 * mapScale, 150 * mapScale)
    const modal = rect(Math.max(6, (w - 920) / 2), Math.max(6, (h - 630) / 2), Math.min(920, w - 12), Math.min(630, h - 12))
    return { w, h, hero, boss, map, modal, battle, bag, move: rect(edge, h - edge - pad, pad, pad), aim: rect(w - edge - pad, h - edge - pad, pad, pad) }
}

export function victoryLayout({ h, move, aim }: ReturnType<typeof hudLayout>) {
    const width = aim.x - (move.x + move.width) - 12
    // Cards end at move.y. Share the gap between sticks with the interaction button.
    const lines = width >= 570 ? 1 : width >= 250 ? 2 : width >= 140 ? 3 : 4
    const buttonY = Math.max(h - 56, Math.ceil(move.y) + Math.max(30, lines * 12 + 2))
    // Keep the button and its outline inside the canvas even on short viewports.
    const buttonHeight = Math.min(40, h - buttonY - 2)
    return { width, lines, buttonY, buttonHeight, y: Math.max(h - 82, Math.round((move.y + buttonY) / 2)) }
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
    // The side portrait costs 38 px including margins. Move it above the bars
    // when the remaining width cannot hold the resource label at 10 px.
    const rowCount = Math.ceil(count / columns)
    const stacked = !bag && width < 125 && rowCount * stackedStep <= space
    const strideY = stacked ? Math.min(48, Math.floor(space / rowCount)) : step
    const box = (i: number) => {
        const extra = i - (count - overflow)
        if (extra >= 0 && overflow) {
            const stride = Math.min(179, Math.floor((w - 204) / overflow))
            return rect(hero.x + extra * stride, 3, stride - 3, 45)
        }
        const height = stacked || (bag && width < 125 && rows === 1) ? 45 : strideY - 3
        return rect(hero.x + (i % columns) * (width + 3), top + Math.floor(i / columns) * strideY, width, height)
    }
    return { box, next: top + rowCount * strideY }
}

export function traitLayout({ hero, boss, battle, map, move, w }: ReturnType<typeof hudLayout>, next: number, count: number) {
    if (next + count * 25 + 32 <= move.y) {
        return { box: (i: number) => rect(8, next + i * 25, Math.min(166, hero.width), 22), debugY: next + count * 25 }
    }
    // Prefer the space under the party, then the gap before the chest or below the minimap.
    const mapBottom = map.y + map.height + 4
    const headerEnd = (battle ? boss.x + boss.width : hero.x + hero.width) + 5
    const headerTop = Math.max(50, hero.y)
    const areas = [
        rect(8, next, (next >= mapBottom ? w : map.x) - 12, move.y - next),
        rect(headerEnd, headerTop, w - 86 - headerEnd, hero.y + hero.height - headerTop),
        rect(map.x, mapBottom, w - map.x - 5, move.y - mapBottom),
        rect(8, 4, w - 302, hero.y - 5),
    ]
    const capacity = (a: ReturnType<typeof rect>) => Math.max(0, Math.floor(a.height / 21)) * Math.max(0, a.width)
    const area = areas.find(a => a.width >= 94 && Math.floor(a.width / 94) * Math.floor(a.height / 21) >= count)
        ?? areas.reduce((a, b) => capacity(a) >= capacity(b) ? a : b)
    const rowsAboveDebug = Math.floor((area.height - 32) / 21)
    const keepDebug = area === areas[0] && rowsAboveDebug * Math.floor(area.width / 94) >= count
    const rows = Math.max(1, keepDebug ? rowsAboveDebug : Math.floor(area.height / 21))
    const columns = Math.max(1, Math.ceil(count / rows))
    const stride = Math.min(169, Math.floor(area.width / columns))
    const box = (i: number) => rect(area.x + (i % columns) * stride, area.y + Math.floor(i / columns) * 21, stride - 3, 18)
    return { box, debugY: area === areas[0] ? next + Math.ceil(count / columns) * 21 : next }
}
export function mapFit(w: number, h: number, width: number, height: number) {
    const scale = Math.min((w - 24) / width, (h - 72) / height)
    return { x: (w - width * scale) / 2, y: 24 + (h - height * scale) / 2, scale }
}
