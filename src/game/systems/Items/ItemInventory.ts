// src/game/systems/Items/ItemInventory.ts
//
// Runtime owner of the items the player is holding in the "bolsa" (backpack).
// It replaces the old `availableItems: Set<Item>` that scattered loose items
// across the arena: every held item is stored here with a hidden sprite and is
// surfaced to the UI through the `inventory-change` event.
//
// The class intentionally exposes a Set-like surface (`add`, `delete`, `clear`,
// `values`, `forEach`, iteration) so existing call sites keep working, and adds
// the ordering/grouping operations the backpack needs.

import { EventBus } from "../../tools/EventBus"
import type { Item } from "./Item"
import { depositOrigin, type ItemDeposit } from "./ItemDeposit"
import { ItemRegistry } from "./ItemRegistry"
import { saveItem, type SavedItem } from "./SavedItem"
import { emptyGroups, reorderWithinCategory, type InventoryCategory, type InventoryGroups } from "./ItemInventoryLayout"

export class ItemInventory implements Iterable<Item> {
    private items: Item[] = []

    get size(): number {
        return this.items.length
    }

    [Symbol.iterator](): Iterator<Item> {
        return this.items[Symbol.iterator]()
    }

    values(): IterableIterator<Item> {
        return this.items[Symbol.iterator]()
    }

    forEach(callback: (item: Item) => void): void {
        for (const item of this.items) callback(item)
    }

    has(item: Item): boolean {
        return this.items.includes(item)
    }

    findById(id: string): Item | undefined {
        return this.items.find((item) => item.id === id)
    }

    /**
     * Adds the item to the backpack and hides its in-world sprite. Idempotent.
     *
     * `deposit` tells the backpack where the item visually came from so it can fly
     * it into the bag; without an origin the item is stored silently (save
     * hydration, drops that already ended on the backpack).
     */
    add(item: Item, deposit?: ItemDeposit): this {
        if (!this.items.includes(item)) {
            this.items.push(item)
        }
        item.store()

        // Emitted before the group update so the backpack can reserve the item and
        // keep it out of the grid while it is still flying.
        const from = depositOrigin(deposit)
        if (from) EventBus.emit("inventory-deposit", { item, from })

        this.emit()
        return this
    }

    delete(item: Item): boolean {
        const index = this.items.indexOf(item)
        if (index === -1) return false

        this.items.splice(index, 1)
        this.emit()
        return true
    }

    clear(): void {
        this.items = []
        this.emit()
    }

    categoryOf(item: Item): InventoryCategory {
        return ItemRegistry.categoryOf(item)
    }

    slotOf(item: Item) {
        const category = this.categoryOf(item)
        let index = 0
        for (const held of this.items) {
            if (held === item) return index
            if (this.categoryOf(held) === category) index++
        }
        return -1
    }

    /** Held items grouped by category, ready for the backpack UI. */
    snapshot(): InventoryGroups<Item> {
        return this.groupItems()
    }

    private groupItems(): InventoryGroups<Item> {
        const groups = emptyGroups<Item>()
        for (const item of this.items) {
            groups[this.categoryOf(item)].push(item)
        }
        return groups
    }

    /**
     * Moves an item to `targetIndex` inside its own category. Returns true when the
     * order actually changed, so callers persist only real moves.
     */
    reorder(id: string, targetIndex: number): boolean {
        const entries = this.items.map((item) => ({ id: item.id, category: this.categoryOf(item) }))
        const ordered = reorderWithinCategory(entries, id, targetIndex)
        const byId = new Map(this.items.map((item) => [item.id, item]))
        const next = ordered.map((entry) => byId.get(entry.id) as Item)
        const changed = next.some((item, index) => item !== this.items[index])

        this.items = next
        this.emit()
        return changed
    }

    /**
     * Serializes the held items for persistence, preserving backpack order.
     * Temporary items (thief's gloves) are excluded from the permanent save.
     */
    serialize(): SavedItem[] {
        return this.items.filter((item) => !item.temporarySource).map(saveItem)
    }

    emit(): void {
        EventBus.emit("inventory-change", this.groupItems())
    }
}
