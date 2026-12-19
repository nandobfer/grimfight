import { topRightAnchor, type Rect } from "../Items/InventoryBagLayout"
import type { ArenaInteractives } from "./ArenaInteractives"

export function chestLayout(region: Rect, p: ArenaInteractives["chest"]) {
    const size = { width: p.size, height: p.size }
    const center = topRightAnchor(region, size, 6)
    const x = center.x - p.pivot.x,
        y = center.y - p.pivot.y
    return { center, size, x, y, badge: { x: x + p.badge.x, y: y + p.badge.y }, mouth: { x: x + p.mouth.x, y: y + p.mouth.y } }
}
