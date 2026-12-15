import { describe, expect, it, vi } from "vitest"

// `ItemInventory` reads categories from the registry, which loads every item
// class (and Phaser). The registry is replaced by the category carried by the
// test items, and `EventBus` gets the shared Phaser-free emitter.
vi.mock("phaser", async () => (await import("./inventoryBagDoubles")).createPhaserMock())
vi.mock("../../src/game/systems/Items/ItemRegistry", () => ({
    ItemRegistry: { categoryOf: (item: { category: string }) => item.category },
}))

import { ItemInventory } from "../../src/game/systems/Items/ItemInventory"
import type { Item } from "../../src/game/systems/Items/Item"

function heldItem(id: string, category: "artifact" | "completed" | "component") {
    return { id, key: id, category, store: () => undefined } as unknown as Item
}

function inventoryWith(ids: string[]) {
    const inventory = new ItemInventory()
    for (const id of ids) inventory.add(heldItem(id, "component"))
    return inventory
}

const order = (inventory: ItemInventory) => [...inventory].map((item) => item.id)

describe("ItemInventory.reorder", () => {
    it("reports a change and applies the new order when the item moves", () => {
        const inventory = inventoryWith(["c0", "c1", "c2"])

        expect(inventory.reorder("c0", 2)).toBe(true)
        expect(order(inventory)).toEqual(["c1", "c2", "c0"])
    })

    it("reports no change when the item is dropped on its own position", () => {
        const inventory = inventoryWith(["c0", "c1", "c2"])

        expect(inventory.reorder("c1", 1)).toBe(false)
        expect(order(inventory)).toEqual(["c0", "c1", "c2"])
    })

    it("never adds or removes items while reordering", () => {
        const inventory = inventoryWith(["c0", "c1", "c2"])

        inventory.reorder("c2", 0)

        expect(inventory.size).toBe(3)
        expect(new Set(order(inventory))).toEqual(new Set(["c0", "c1", "c2"]))
    })
})
