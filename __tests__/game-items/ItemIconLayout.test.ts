import { expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { ItemIcon } from "../../src/ui/components/ItemIcon"
import { equippedX, equippedY, EQUIPPED_SIZE, ITEM_SIZE, previewPosition } from "../../src/game/systems/Items/ItemIconLayout"

it("retains the equipped row above the bars", () => {
    expect(EQUIPPED_SIZE).toBe(16)
    expect([0,1,2].map(i => equippedX(100,i))).toEqual([84,100,116])
    expect(equippedY(100)).toBe(40)
})

it("avoids the front unit, the counter and the next row even when the target is surrounded", () => {
    const occupied = [
        { left: 268, right: 332, top: 284, bottom: 348 },
        { left: 268, right: 332, top: 400, bottom: 480 },
        { left: 180, right: 265, top: 340, bottom: 410 },
    ]
    const view = { width: 768, height: 768 }
    const spot = previewPosition(300, 400, view, occupied, () => false)!
    for (const b of occupied) {
        expect(spot.x + 16 < b.left || spot.x - 16 > b.right || spot.y + 16 < b.top || spot.y - 16 > b.bottom).toBe(true)
    }
    expect(previewPosition(300, 400, view, occupied, () => true)).toBeUndefined()
})

it.each([true,false])("renders the same native icon with highlight=%s", highlight => {
    expect(ITEM_SIZE).toBe(32)
    const html = renderToStaticMarkup(createElement(ItemIcon, { itemKey: "sword", highlight }))
    expect(html).toContain('src="assets/items/sword.png"')
    expect(html).toContain('width="32" height="32"')
})
