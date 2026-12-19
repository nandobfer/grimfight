import { describe, expect, it, vi } from "vitest"

// The Phaser double lives in `inventoryBagDoubles.ts`; the dynamic import keeps the
// hoisted factory self-contained.
vi.mock("phaser", async () => (await import("./inventoryBagDoubles")).createPhaserMock())

import { InventoryBag } from "../../src/game/ui/InventoryBag"
import { themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { ITEM_FLY_DEPTH } from "../../src/game/systems/Items/InventoryDepths"
import {
    REGION,
    VIEWPORT,
    type FakeGameObject,
    bagSprite,
    blocker,
    contentContainer,
    createInventoryDouble,
    createSceneDouble,
    fakeItem,
    scrollThumb,
} from "./inventoryBagDoubles"

describe("InventoryBag initialization", () => {
    it("builds the bag before reading any sprite measurement", () => {
        const { scene, created } = createSceneDouble()
        const bag = new InventoryBag(scene, createInventoryDouble([]))

        const sprite = bagSprite(created)
        expect(sprite.textureKey).toBe("dark-dungeon")
        expect(sprite.displayWidth).toBeGreaterThan(0)
        expect(sprite.displayHeight).toBeGreaterThan(0)

        bag.dispose()
    })

    it("anchors the icon to the top-right corner of the arena", () => {
        const { scene, created } = createSceneDouble()
        const bag = new InventoryBag(scene, createInventoryDouble([]))
        const sprite = bagSprite(created)

        const right = REGION.x + REGION.width
        const top = REGION.y
        const box = {
            left: sprite.x - sprite.displayWidth / 2,
            right: sprite.x + sprite.displayWidth / 2,
            top: sprite.y - sprite.displayHeight / 2,
            bottom: sprite.y + sprite.displayHeight / 2,
        }

        expect(box.right).toBeLessThanOrEqual(right)
        expect(box.top).toBeGreaterThanOrEqual(top)
        expect(right - box.right).toBeLessThan(VIEWPORT.width / 4)
        expect(box.top - top).toBeLessThan(VIEWPORT.height / 4)
        expect(right - box.right).toBeLessThan(box.left - REGION.x)

        bag.dispose()
    })

    it("opens, closes and reopens the panel without throwing", () => {
        const { scene } = createSceneDouble()
        const bag = new InventoryBag(scene, createInventoryDouble([]))

        expect(() => bag.open()).not.toThrow()
        expect(() => bag.close()).not.toThrow()
        expect(() => bag.open()).not.toThrow()
        expect(() => bag.toggle()).not.toThrow()

        bag.dispose()
    })

    it("destroys its Phaser objects on dispose", () => {
        const { scene, created } = createSceneDouble()
        const bag = new InventoryBag(scene, createInventoryDouble([]))

        bag.dispose()

        expect(bagSprite(created).destroyed).toBe(true)
        expect(contentContainer(created).destroyed).toBe(true)
    })
})

describe("InventoryBag fly-in animation", () => {
    const from = { x: REGION.x + 20, y: REGION.y + REGION.height - 20 }

    function flights(created: FakeGameObject[]) {
        return created.filter((object) => object.kind === "image" && object !== bagSprite(created))
    }

    it("flies a deposited item from its origin and lands it in a slot", () => {
        const { scene, created } = createSceneDouble()
        const items = [fakeItem("component", 0)]
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        expect(items[0].slotPosition).toBeDefined()

        EventBus.emit("inventory-deposit", { item: items[0], from })

        const flight = flights(created)[0]
        expect(flight).toBeDefined()
        expect(flight.textureKey).toBe("texture-component")
        expect(flight.x).toBe(from.x)
        expect(flight.y).toBe(from.y)
        expect(flight.depth).toBe(ITEM_FLY_DEPTH)
        expect(flight.interactive).toBe(false)

        // While the copy flies, the item stays hidden and out of the grid: no duplicate.
        expect(items[0].stored).toBe(true)
        expect(items[0].slotPosition).toBeUndefined()

        expect(flight.scale).toBe(1)
        for (let i = 0; i < 60 && !flight.destroyed; i++) bag.animate(16)
        expect(flight.x).toBe(bagSprite(created).x)
        expect(flight.y).toBe(bagSprite(created).y+3)

        expect(flight.destroyed).toBe(true)
        expect(items[0].stored).toBe(false)
        expect(items[0].slotPosition).toBeDefined()

        bag.dispose()
    })

    it("ignores a repeated deposit while the item is still flying", () => {
        const { scene, created } = createSceneDouble()
        const items = [fakeItem("component", 0)]
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        EventBus.emit("inventory-deposit", { item: items[0], from })
        EventBus.emit("inventory-deposit", { item: items[0], from: { x: 1, y: 1 } })

        expect(flights(created)).toHaveLength(1)

        bag.dispose()
    })

    it.each([1, 4])('shows an open frame before receiving an item at %dx with the panel closed', speed => {
        const { scene, created } = createSceneDouble()
        scene.tweens.timeScale = speed
        const item = fakeItem('component', 0)
        const bag = new InventoryBag(scene, createInventoryDouble([item]))
        bag.flyToBag(item, from)
        const flight = flights(created)[0]
        const frames = themes[0].interactives.chest.active
        let received = false
        for (let i = 0; i < 60 && !flight.destroyed; i++) {
            bag.animate(16)
            if (!flight.destroyed && bagSprite(created).frame.name === frames.at(-1)) received = true
        }
        expect(received).toBe(true)
        expect(flight.destroyed).toBe(true)
        expect(item.stored).toBe(true)
        for (let i = 0; i < 60; i++) bag.animate(16)
        expect(bagSprite(created).frame.name).toBe(frames[0])
        bag.dispose()
    })

    it('redirects pending copies to the new mouth without restarting or duplicating them', () => {
        const { scene, created } = createSceneDouble()
        const items = [fakeItem('component', 0), fakeItem('component', 1)]
        const bag = new InventoryBag(scene, createInventoryDouble(items))
        for (const item of items) bag.flyToBag(item, from)
        bag.animate(100)
        const theme = structuredClone(themes[2])
        const chest = theme.interactives.chest
        chest.mouth = { x: 30, y: 34 }
        const first = flights(created)[0]
        const position = { x: first.x, y: first.y }
        bag.applyTheme(theme)
        expect(first).toMatchObject(position)
        for (let i = 0; i < 60; i++) bag.animate(16)
        expect(flights(created)).toHaveLength(items.length)
        for (const flight of flights(created)) {
            expect(flight.destroyed).toBe(true)
            expect(flight.x).toBeCloseTo(bagSprite(created).x + chest.mouth.x - chest.pivot.x)
            expect(flight.y).toBeCloseTo(bagSprite(created).y + chest.mouth.y - chest.pivot.y)
        }
        bag.dispose()
    })

    it('cancels a previous flight before another starts for the same item',()=>{
        const {scene,created}=createSceneDouble()
        const item=fakeItem('component',0)
        const bag=new InventoryBag(scene,createInventoryDouble([item]))
        bag.open()
        bag.flyToBag(item,from)
        const stale=flights(created)[0]
        bag.animate(100)
        bag.cancelFlights()
        bag.flyToBag(item,from)
        expect(stale.destroyed).toBe(true)
        bag.animate(100)
        expect(flights(created).at(-1)?.destroyed).toBe(false)
        expect(item.stored).toBe(true)
        for (let i = 0; i < 60; i++) bag.animate(16)
        expect(item.stored).toBe(false)
        bag.dispose()
    })

    it("drops in-flight copies when the run is reset", () => {
        const { scene, created } = createSceneDouble()
        const items = [fakeItem("component", 0)]
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        EventBus.emit("inventory-deposit", { item: items[0], from })
        const flight = flights(created)[0]

        bag.cancelFlights()

        expect(flight.destroyed).toBe(true)
        for (let i = 0; i < 60; i++) bag.animate(16)
        expect(items[0].stored).toBe(true)

        bag.dispose()
    })

    it("destroys in-flight copies on dispose", () => {
        const { scene, created } = createSceneDouble()
        const items = [fakeItem("component", 0)]
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        EventBus.emit("inventory-deposit", { item: items[0], from })
        const flight = flights(created)[0]

        bag.dispose()

        expect(flight.destroyed).toBe(true)
        expect(flights(created).every(copy => copy.destroyed)).toBe(true)
    })
})

describe("InventoryBag grid growth", () => {
    it("grows the panel with the content and caps the width at five columns", () => {
        const widths: number[] = []

        for (const count of [1, 3, 5, 6, 16]) {
            const { scene, created } = createSceneDouble()
            const items = Array.from({ length: count }, (_value, index) => fakeItem("component", index))
            const bag = new InventoryBag(scene, createInventoryDouble(items))

            bag.open()
            widths.push(blocker(created).width)
            // The scroll surface must follow the panel: Phaser captures the hit area
            // when `setInteractive` runs, so a stale geom would kill panel gestures.
            expect(blocker(created).hitArea?.width).toBe(blocker(created).width)
            expect(blocker(created).hitArea?.height).toBe(blocker(created).height)
            bag.dispose()
        }

        for (let index = 1; index < widths.length; index++) {
            expect(widths[index]).toBeGreaterThanOrEqual(widths[index - 1])
        }

        expect(widths[2]).toBeGreaterThan(widths[0])
        // Five columns need 5 * 46 + 4 * 6 of grid, but the panel never grows past it.
        expect(widths[3]).toBe(widths[2])
        expect(widths[4]).toBe(widths[2])
    })

    it("keeps three rows of height and scrolls the rest", () => {
        const { scene, created } = createSceneDouble()
        const items = Array.from({ length: 16 }, (_value, index) => fakeItem("component", index))
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        const before = blocker(created).height
        const shownBefore = items.filter((item) => !item.stored).length

        // Rows 4 do not fit the three-row window, so the last item stays hidden.
        expect(shownBefore).toBe(15)
        expect(scrollThumb(created).visible).toBe(true)
        const thumb = scrollThumb(created)
        const panel = blocker(created)
        expect(thumb.x).toBeGreaterThan(panel.x)
        expect(thumb.x + thumb.width).toBeLessThanOrEqual(panel.x + panel.width)
        expect(thumb.y).toBeGreaterThan(panel.y)
        expect(thumb.y + thumb.height).toBeLessThanOrEqual(panel.y + panel.height)

        bag.scrollBy(VIEWPORT.height)
        expect(blocker(created).height).toBe(before)
        expect(items.filter((item) => item.stored).length).toBe(5)
        expect(items[0].stored).toBe(true)

        bag.scrollBy(-VIEWPORT.height)
        expect(items.filter((item) => item.stored).length).toBe(1)
        expect(items[0].stored).toBe(false)

        bag.dispose()
    })

    it("hides the scrollbar when everything fits", () => {
        const { scene, created } = createSceneDouble()
        const items = Array.from({ length: 3 }, (_value, index) => fakeItem("component", index))
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()

        expect(scrollThumb(created).visible).toBe(false)
        expect(items.every((item) => !item.stored)).toBe(true)

        bag.dispose()
    })

    it("hides every item while the panel is closed", () => {
        const { scene } = createSceneDouble()
        const items = Array.from({ length: 4 }, (_value, index) => fakeItem("component", index))
        const bag = new InventoryBag(scene, createInventoryDouble(items))

        bag.open()
        bag.close()

        expect(items.every((item) => item.stored)).toBe(true)

        bag.dispose()
    })
})
