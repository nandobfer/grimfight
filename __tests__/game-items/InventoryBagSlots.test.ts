import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => (await import("./inventoryBagDoubles")).createPhaserMock())

import { InventoryBag } from "../../src/game/ui/InventoryBag"
import { EventBus } from "../../src/game/tools/EventBus"
import type { Item } from "../../src/game/systems/Items/Item"
import {
    REGION,
    VIEWPORT,
    type FakeItem,
    contentContainer,
    panelContainer,
    createInventoryDouble,
    createSceneDouble,
    fakeItem,
} from "./inventoryBagDoubles"

type Point = { worldX: number; worldY: number }

/** World point at the centre of the slot where the item is currently drawn. */
function slotPoint(item: FakeItem): Point {
    if (!item.slotPosition) throw new Error(`${item.id} is not drawn in a slot`)

    return { worldX: item.slotPosition.x, worldY: item.slotPosition.y }
}

function components(count: number) {
    return Array.from({ length: count }, (_value, index) => fakeItem("component", index))
}

function openBag(items: FakeItem[]) {
    const double = createSceneDouble()
    const inventory = createInventoryDouble(items)
    const bag = new InventoryBag(double.scene, inventory)
    bag.open()

    return { ...double, inventory, bag }
}

const asItem = (item: FakeItem) => item as unknown as Item
const asPointer = (point: Point) => point as unknown as Phaser.Input.Pointer

describe("InventoryBag.slotAt", () => {
    it("resolves the item drawn in the visible slot under the pointer", () => {
        const items = components(4)
        const { bag } = openBag(items)

        for (const item of items) {
            const point = slotPoint(item)
            expect(bag.slotAt(point.worldX, point.worldY)?.item).toBe(item)
            for (const sign of [-1, 1]) {
                expect(bag.slotAt(point.worldX + sign * 22, point.worldY)?.item).toBe(item)
                expect(bag.slotAt(point.worldX + sign * 24, point.worldY)).toBeUndefined()
            }
        }

        bag.dispose()
    })

    it("resolves slots that only became visible after scrolling", () => {
        const items = components(16)
        const { bag } = openBag(items)
        const last = items[items.length - 1]
        expect(last.slotPosition).toBeUndefined()

        bag.scrollBy(VIEWPORT.height)
        const point = slotPoint(last)

        expect(bag.slotAt(point.worldX, point.worldY)?.item).toBe(last)

        bag.dispose()
    })

    it("ignores rows scrolled out of the window, even where the header covers them", () => {
        const items = components(16)
        const { bag } = openBag(items)
        const first = slotPoint(items[0])
        // An item shown before and after scrolling tells how far the rows moved.
        const anchorBefore = slotPoint(items[10])

        bag.scrollBy(VIEWPORT.height)
        const shift = anchorBefore.worldY - slotPoint(items[10]).worldY
        expect(shift).toBeGreaterThan(0)

        // Where the first row now sits, above the scroll window.
        expect(bag.slotAt(first.worldX, first.worldY - shift)).toBeUndefined()

        bag.dispose()
    })

    it("ignores the empty cells at the end of a category", () => {
        const items = components(6)
        const { bag } = openBag(items)
        // Second row holds a single item: the cell next to it is empty.
        const column = slotPoint(items[1]).worldX
        const secondRow = slotPoint(items[5]).worldY

        expect(bag.slotAt(column, secondRow)).toBeUndefined()

        bag.dispose()
    })

    it("resolves nothing once the panel is closed", () => {
        const items = components(3)
        const { bag } = openBag(items)
        const point = slotPoint(items[0])

        bag.close()

        expect(bag.slotAt(point.worldX, point.worldY)).toBeUndefined()

        bag.dispose()
    })

    it("never targets the dragged item or an item still flying into the bag", () => {
        const items = components(3)
        const { bag, emitInput } = openBag(items)
        const dragged = slotPoint(items[0])
        const flying = slotPoint(items[1])
        const resting = slotPoint(items[2])

        emitInput("dragstart", {}, items[0].sprite)
        EventBus.emit("inventory-deposit", { item: items[1], from: { x: REGION.x, y: REGION.y } })

        expect(bag.slotAt(dragged.worldX, dragged.worldY)).toBeUndefined()
        expect(bag.slotAt(flying.worldX, flying.worldY)).toBeUndefined()
        expect(bag.slotAt(resting.worldX, resting.worldY)?.item).toBe(items[2])

        bag.dispose()
    })
})

describe("InventoryBag slot highlight", () => {
    function highlight(created: Parameters<typeof contentContainer>[0]) {
        const graphics = contentContainer(created).children[1]
        if (!graphics) throw new Error("InventoryBag did not create its slot highlight")

        return graphics
    }

    it("reuses one graphics object no matter how often the target changes", () => {
        const items = components(4)
        const { bag, created, listenerCount } = openBag(items)
        const objects = created.length
        const listeners = listenerCount()

        for (let round = 0; round < 10; round++) {
            bag.highlightSlot(asItem(items[round % items.length]))
            bag.highlightSlot(undefined)
        }
        bag.highlightSlot(asItem(items[2]))

        expect(created.length).toBe(objects)
        expect(listenerCount()).toBe(listeners)
        expect(highlight(created).calls.at(-1)).toBe("strokeRoundedRect")

        bag.dispose()
    })

    it("draws the outline exactly over the slot sprite, before and after scrolling", () => {
        const items = components(16)
        const { bag, created } = openBag(items)
        const graphics = highlight(created)
        const panel = panelContainer(created)
        const content = contentContainer(created)
        // Phaser renders a container child at the sum of every parent transform.
        const renderedCentre = () => {
            const [x, y, width, height] = graphics.strokes[graphics.strokes.length - 1]
            return { worldX: panel.x + content.x + x + width / 2, worldY: panel.y + content.y + y + height / 2 }
        }

        bag.highlightSlot(asItem(items[2]))
        expect(renderedCentre()).toEqual(slotPoint(items[2]))

        bag.scrollBy(VIEWPORT.height)
        bag.highlightSlot(asItem(items[15]))
        expect(renderedCentre()).toEqual(slotPoint(items[15]))

        bag.dispose()
    })

    it("clears the outline when the target goes away or the panel closes", () => {
        const items = components(3)
        const { bag, created } = openBag(items)
        const graphics = highlight(created)

        bag.highlightSlot(asItem(items[1]))
        bag.highlightSlot(undefined)
        expect(graphics.calls.at(-1)).toBe("clear")

        bag.highlightSlot(asItem(items[1]))
        bag.close()
        expect(graphics.calls.at(-1)).toBe("clear")

        bag.dispose()
        expect(graphics.destroyed).toBe(true)
    })
})

describe("InventoryBag.handleSlotDrop", () => {
    it("only reorders the dropped item and saves the new order right away", () => {
        const items = components(4)
        const { bag, inventory, saveProgress } = openBag(items)
        const target = slotPoint(items[2])

        bag.handleSlotDrop(asItem(items[0]), asPointer(target))

        expect(inventory.reorder).toHaveBeenCalledTimes(1)
        expect(inventory.order()).not.toEqual(items.map((item) => item.id))
        expect(inventory.order().indexOf(items[0].id)).toBe(2)
        expect(saveProgress).toHaveBeenCalledTimes(1)
        expect(inventory.delete).not.toHaveBeenCalled()
        expect(inventory.size).toBe(items.length)

        bag.dispose()
    })

    it("does not save when the drop keeps the same order", () => {
        const items = components(3)
        const { bag, saveProgress } = openBag(items)

        bag.handleSlotDrop(asItem(items[1]), asPointer(slotPoint(items[1])))

        expect(saveProgress).not.toHaveBeenCalled()

        bag.dispose()
    })

    it("ignores drops on another category or on an empty cell", () => {
        const items = [fakeItem("artifact", 0, "artifact"), ...components(6)]
        const { bag, inventory, saveProgress } = openBag(items)
        const component = items[1]
        const emptyCell = { worldX: slotPoint(items[2]).worldX, worldY: slotPoint(items[6]).worldY }

        bag.handleSlotDrop(asItem(component), asPointer(slotPoint(items[0])))
        bag.handleSlotDrop(asItem(component), asPointer(emptyCell))

        expect(inventory.reorder).not.toHaveBeenCalled()
        expect(saveProgress).not.toHaveBeenCalled()

        bag.dispose()
    })
})

describe("InventoryBag active item drag", () => {
    const pointer = asPointer({ worldX: 0, worldY: 0 })

    it("asks the dragged item to re-resolve its preview after the grid moved", () => {
        const items = components(16)
        const { bag, emitInput } = openBag(items)

        emitInput("dragstart", pointer, items[0].sprite)
        bag.beginItemDrag(asItem(items[0]), pointer)
        bag.scrollBy(VIEWPORT.height)

        expect(items[0].refreshDragFeedback).toHaveBeenCalledWith(pointer)
        expect(items[1].refreshDragFeedback).not.toHaveBeenCalled()

        bag.dispose()
    })

    it("re-resolves the preview of a component dragged from a creature when the bag scrolls", () => {
        const items = components(16)
        const { bag } = openBag(items)
        // Still equipped while dragged: it is not part of the bag inventory.
        const equipped = fakeItem("component", 99)

        bag.beginItemDrag(asItem(equipped), pointer)
        bag.scrollBy(VIEWPORT.height)

        expect(equipped.refreshDragFeedback).toHaveBeenCalledWith(pointer)

        bag.dispose()
    })

    it("drops the recipe when the panel closes mid-drag, without another pointer move", () => {
        const items = components(3)
        const { bag } = openBag(items)

        bag.beginItemDrag(asItem(items[0]), pointer)
        bag.close()

        expect(items[0].dropMergePreview).toHaveBeenCalledTimes(1)

        bag.dispose()
    })

    it("drops the recipe when the pointer leaves the canvas mid-drag", () => {
        const items = components(3)
        const { bag, emitInput } = openBag(items)

        bag.beginItemDrag(asItem(items[0]), pointer)
        emitInput("gameout")
        expect(items[0].dropMergePreview).toHaveBeenCalledTimes(1)

        // Once the drag is over, leaving the canvas has nothing to drop.
        bag.endItemDrag(asItem(items[0]))
        emitInput("gameout")
        expect(items[0].dropMergePreview).toHaveBeenCalledTimes(1)

        bag.dispose()
    })

    it("tracks the drag owner and releases the canvas listener on dispose", () => {
        const items = components(2)
        const { bag, emitInput, listenerCount } = openBag(items)

        expect(bag.isDraggingItem()).toBe(false)
        bag.beginItemDrag(asItem(items[0]), pointer)
        expect(bag.isDraggingItem()).toBe(true)
        // Another item ending its own gesture does not release the owner.
        bag.endItemDrag(asItem(items[1]))
        expect(bag.isDraggingItem()).toBe(true)

        bag.dispose()
        emitInput("gameout")

        expect(items[0].dropMergePreview).not.toHaveBeenCalled()
        expect(listenerCount()).toBe(0)
        expect(bag.isDraggingItem()).toBe(false)
    })
})
