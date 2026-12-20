import { economy } from "./AdventureEconomyBalance"
import { cellRect, scrollbarGeometry, type Rect } from "../../Items/InventoryBagLayout"

export const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height })
export function inventoryLayout(w: number, h: number, shop: boolean, scroll: number, battle = false) {
    // Without the merchant, one row and the compact inspector fit in less usable height.
    const stacked = w < 620 && h >= (shop ? 540 : 460)
    const compact = h < 585 || (stacked && h < 740)
    const top = stacked ? 148 : 54
    const compactBattle = battle && !shop && !stacked && w < 620
    const width = compactBattle ? Math.min(274, w - 110) : Math.min(compact && !stacked ? 274 : 338, w - 20)
    const x = w - width - 10
    // Keep one full row and the paged inspector reachable on short phones.
    const shortShop = stacked && shop && h < 602
    const shopHeight = stacked && shop ? (shortShop ? 78 : 110) : 0
    const y = top + shopHeight
    const step = Math.floor(Math.min(compact ? 46 : 56, (width - 40) / economy.columns))
    const gridY = y + (compact ? 132 : 156)
    const total = Math.ceil(economy.capacity / economy.columns)
    const reserved = compactBattle ? 138 : compact && !stacked ? 18 : 170
    const rows = Math.max(1, Math.min(total, compact ? 3 : 4, Math.floor((h - gridY - reserved) / step)))
    const max = total - rows
    const first = Math.min(max, Math.max(0, Math.round(scroll)))
    const grid = rect(x + 12, gridY, width - 24, rows * step)
    const bottom = gridY + grid.height + 12
    const bag = rect(x, y, width, bottom - y)
    const shopWidth = Math.min(compact ? 226 : 274, x - 18)
    const shopBox = stacked ? rect(x, top, width, shopHeight - 8) : rect(x - shopWidth - 10, y, shopWidth, Math.min(348, h - y - 10))
    const free = (shop ? shopBox.x : x) - 18
    const infoWidth = Math.min(296, Math.max(220, free))
    // The compact inspector needs 110px for the title, actions and one attribute, plus two margins.
    const side = compactBattle ? h - bottom < 110 + 16 && free >= infoWidth : !stacked && h - bottom < 154
    const infoTop = compactBattle ? 158 : Math.min(h - 160, free < 590 ? 158 : y)
    const info = side
        ? rect(Math.max(8, free + 8 - infoWidth), infoTop, infoWidth, Math.min(340, h - infoTop - 8))
        : rect(x, bottom + 8, width, Math.min(286, h - bottom - 16))
    const bar = scrollbarGeometry(rect(x + width - 16, gridY, 8, grid.height - 6), total * step, rows * step, first * step)
    const metrics = { slotSize: step - 6, gap: 6, maxColumns: economy.columns, maxRows: rows }
    const cell = (i: number) => cellRect(i % economy.columns, (Math.floor(i / economy.columns) - first) * step, grid, metrics)
    return { bag, shopBox, info, grid, bar, cell, max, first, rows, step, compact, stacked, shortShop, compactBattle, side }
}
