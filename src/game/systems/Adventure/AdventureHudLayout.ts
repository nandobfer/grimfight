import { rect, type inventoryLayout } from "./Economy/AdventureInventoryLayout"
export function hudLayout(w: number, h: number, battle: boolean, bag?: ReturnType<typeof inventoryLayout>, shop = false) {
    const tiny = w < 620,
        narrow = w < 940 || (battle && w < 1080),
        short = h < 480,
        stacked = bag?.stacked
    const top = narrow || bag ? 50 : 8
    const left = bag && !stacked ? (shop ? bag.shopBox.x : bag.bag.x) : battle && tiny && !bag ? w - 82 : w
    const split = battle && (tiny || (!!bag && left < 620))
    // A lateral inspector needs the portrait row directly below the hero, beside the boss.
    const column = split && left < 245 && !(bag?.compactBattle && bag.side)
    const heroWidth = Math.min(narrow || bag ? 205 : 285, (split && !column ? left * 0.47 : left) - 14)
    const hero = rect(7, top, heroWidth, short || bag || narrow ? 62 : 86)
    const bossWidth = split ? (column ? left - 12 : left - heroWidth - 21) : Math.min(350, w - 2 * (heroWidth + 24))
    const boss = rect(split ? (column ? 6 : heroWidth + 14) : (w - bossWidth) / 2, top + (column ? 66 : 0), bossWidth, column ? 116 : 82)
    const pad = Math.min(138, h * 0.28, w * 0.27),
        edge = Math.min(26, h * 0.04)
    const mapRoom = column ? w - (boss.x + boss.width) - 18 : w
    const mapScale = Math.min(1, h / 700, w / 620, (h - pad - edge - 140) / 150, mapRoom / 180)
    const map = rect(w - 12 - 180 * mapScale, 138, 180 * mapScale, 150 * mapScale)
    const modal = rect(Math.max(6, (w - 920) / 2), Math.max(6, (h - 630) / 2), Math.min(920, w - 12), Math.min(630, h - 12))
    return { w, h, hero, boss, map, modal, move: rect(edge, h - edge - pad, pad, pad), aim: rect(w - edge - pad, h - edge - pad, pad, pad) }
}
export function mapFit(w: number, h: number, width: number, height: number) {
    const scale = Math.min((w - 24) / width, (h - 72) / height)
    return { x: (w - width * scale) / 2, y: 24 + (h - height * scale) / 2, scale }
}
