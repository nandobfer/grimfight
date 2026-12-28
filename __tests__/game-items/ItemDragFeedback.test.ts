import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// The deep double lets the real item classes, the registry and `Creature` load in
// Node, so the bag preview is compared against the real recipes and the real
// creature merge lookup.
vi.mock("phaser", async () => (await import("./phaserDeepMock")).createDeepPhaserMock())

// The registry is loaded first, as in the game: it pulls `Item` before the item
// classes that extend it.
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { Creature } from "../../src/game/creature/Creature"
import type { Game } from "../../src/game/scenes/Game"
import { EventBus } from "../../src/game/tools/EventBus"
import type { Item } from "../../src/game/systems/Items/Item"

import { ItemInventory } from "../../src/game/systems/Items/ItemInventory"
import { AudioDirector } from "../../src/game/systems/Audio/AudioDirector"
import { EventEmitter } from "node:events"

type Handler = (...args: unknown[]) => void

/** Chainable game object double that dispatches its own events like Phaser. */
function fakeObject() {
    const handlers = new Map<string, Handler[]>()
    const object: Record<string, unknown> = {
        on: (event: string, handler: Handler) => {
            handlers.set(event, [...(handlers.get(event) ?? []), handler])
            return proxy
        },
        once: (event: string, handler: Handler) => {
            handlers.set(event, [...(handlers.get(event) ?? []), handler])
            return proxy
        },
        off: (event: string) => {
            handlers.delete(event)
            return proxy
        },
        emit: (event: string, ...args: unknown[]) => {
            for (const handler of handlers.get(event) ?? []) handler(...args)
        },
        x: 0,
        y: 0,
        width: 32,
        height: 32,
        displayWidth: 32,
        displayHeight: 32,
        input: { hitArea: { setTo: vi.fn() } },
        setScale: (scale: number) => {
            object.displayWidth = object.displayHeight = 32 * scale
            return proxy
        },
        originX: 0.5,
        originY: 0.5,
        rotation: 0,
        depth: 0,
        visible: true,
        setVisible: (value: boolean) => {
            object.visible = value
            return proxy
        },
    }
    // Every other Phaser setter (`setScale`, `setDepth`, ...) just chains.
    const proxy: Record<string, unknown> = new Proxy(object, {
        get: (target, prop) => (prop in target ? target[prop as string] : () => proxy),
    })

    return proxy as unknown as { emit: (event: string, ...args: unknown[]) => void; visible: boolean }
}

/** The hover border of an item (private in `Item`). */
const border = (item: Item) => (item as unknown as { border: { visible: boolean } }).border

interface FakeBag {
    slot?: Item
    owner?: Item
    blocksPoint: () => boolean
    slotAt: () => { item: Item } | undefined
    highlightSlot: ReturnType<typeof vi.fn>
    beginItemDrag: (item: Item) => void
    endItemDrag: (item: Item) => void
    isDraggingItem: () => boolean
    handleSlotDrop: ReturnType<typeof vi.fn>
    presentItem: ReturnType<typeof vi.fn>
}

function createWorld() {
    const bag: FakeBag = {
        blocksPoint: () => true,
        slotAt: () => (bag.slot ? { item: bag.slot } : undefined),
        highlightSlot: vi.fn(),
        beginItemDrag: (item) => {
            bag.owner = item
        },
        endItemDrag: (item) => {
            if (bag.owner === item) bag.owner = undefined
        },
        isDraggingItem: () => bag.owner !== undefined,
        handleSlotDrop: vi.fn(),
        presentItem: vi.fn(),
    }

    const scene = {
        state: "idle",
        sys: { game: { device: { os: { android: false, iOS: false } } } },
        add: { image: () => fakeObject(), rectangle: () => fakeObject() },
        input: { setDraggable: () => undefined, dragDistanceThreshold: 0, dragTimeThreshold: 0 },
        events: { once: () => undefined },
        tweens: { add: vi.fn(), killTweensOf: vi.fn() },
        grid: { pointerToClient: () => ({ x: 0, y: 0 }), worldToCell: () => undefined },
        playerTeam: { getCreatureInCell: () => undefined },
        availableItems: { add: vi.fn(), has: () => false },
        saveProgress: vi.fn(),
        inventoryBag: bag,
    }

    return { scene: scene as unknown as Game, bag, raw: scene }
}

const pointer = (extra: Record<string, unknown> = {}) => ({ x: 10, y: 10, worldX: 10, worldY: 10, ...extra }) as unknown as Phaser.Input.Pointer
const sprite = (item: Item) => item.sprite as unknown as { emit: (event: string, ...args: unknown[]) => void }

/** What the creature preview would show for `dragged` over a creature holding `equipped`. */
function creaturePreview(dragged: Item, equipped: Item) {
    // A bare creature (real prototype, so the shared transfer rules apply) holding one item.
    const creature = Object.assign(Object.create(Creature.prototype), { items: new Set([equipped]), scene: dragged.scene }) as Creature
    return creature.getMergeResult(dragged)?.result
}

describe("Item drag over the backpack", () => {
    let shown: unknown[]
    const record = (payload: unknown) => shown.push(payload)
    let uuid = 0

    beforeEach(() => {
        shown = []
        vi.stubGlobal("Phaser", { Utils: { String: { UUID: () => `item-${uuid++}` } } })
        EventBus.on("item-tooltip", record)
    })

    afterEach(() => {
        EventBus.off("item-tooltip", record)
        vi.unstubAllGlobals()
    })

    it.each([false,true])("measures the actual slot independently of a false move request: %s", falseMove => {
        const {scene, bag} = createWorld()
        const inventory = new ItemInventory()
        const item = ItemRegistry.create("sword", scene)
        const complete = ItemRegistry.create("adaptivehelm", scene)
        inventory.add(item).add(complete)
        const events = new EventEmitter(), metrics: string[] = []
        events.on("audio-metric", key => { if (key.startsWith("trade_")) metrics.push(key) })
        Object.assign(scene,{availableItems:inventory, events, game:{events:new EventEmitter()}, cameras:{main:{}}})
        const director = scene.audioDirector = new AudioDirector(scene)
        const start = vi.fn(() => true)
        Object.assign(director,{mixer:{ctx:{state:"running"},cache:{ready:()=>({})},start,stop:vi.fn()}})
        bag.handleSlotDrop.mockImplementation(() => inventory.reorder(item.id, 0) || falseMove)
        try {
            sprite(item).emit("dragstart", pointer())
            sprite(item).emit("dragend", pointer())
        } finally { director.dispose() }
        expect(bag.handleSlotDrop).toHaveReturnedWith(falseMove)
        expect([...inventory].map(i => i.id)).toEqual([item.id, complete.id])
        expect(start).toHaveBeenCalledTimes(falseMove ? 2 : 1)
        expect(metrics).toEqual(["trade_gestures", "trade_cancelled", ...(falseMove ? ["trade_false_success"] : [])])
    })

    it("clips the slot hit area at either edge and resets it during drag", () => {
        const { scene } = createWorld()
        const item = ItemRegistry.create("sword", scene)
        const hitArea = item.sprite.input!.hitArea
        item.showInSlot(40, 100, 20, 95, 200)
        expect(hitArea.setTo).toHaveBeenLastCalledWith(-7, 11, 46, 28)
        item.showInSlot(40, 200, 20, 95, 200)
        expect(hitArea.setTo).toHaveBeenLastCalledWith(-7, -7, 46, 23)
        sprite(item).emit("dragstart", pointer())
        expect(hitArea.setTo).toHaveBeenLastCalledWith(expect.closeTo(0), 0, 32, 32)
        sprite(item).emit("dragend", pointer({ wasCanceled: true }))
    })

    it.each([
        ["tear", "cloak"],
        ["cloak", "tear"],
    ])("previews Adaptive Helm for %s dragged over %s", (first, second) => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create(first, scene)
        bag.slot = ItemRegistry.create(second, scene)
        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("drag", pointer(), 10, 10)
        expect(shown.at(-1)).toMatchObject({ key: "adaptivehelm", name: "Adaptive Helm" })
        sprite(dragged).emit("dragend", pointer())
    })

    it("keeps the recipe when Phaser delivers the hover of the slot item after the drag", () => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        const twin = ItemRegistry.create("sword", scene)
        const bow = ItemRegistry.create("bow", scene)

        sprite(dragged).emit("dragstart", pointer())

        // Same kind first, then a different compatible component.
        bag.slot = twin
        sprite(dragged).emit("drag", pointer(), 10, 10)
        sprite(twin).emit("pointerover", pointer())
        expect(shown.at(-1)).toBe(creaturePreview(dragged, twin))
        expect(shown.at(-1)).toBeDefined()

        bag.slot = bow
        sprite(dragged).emit("drag", pointer(), 10, 10)
        sprite(twin).emit("pointerout", pointer())
        sprite(bow).emit("pointerover", pointer())
        expect(shown.at(-1)).toBe(creaturePreview(dragged, bow))
        expect(shown.at(-1)).not.toBe(creaturePreview(dragged, twin))

        expect(bag.highlightSlot).toHaveBeenLastCalledWith(bow)
    })

    it("shows the item itself again, with no outline, once the recipe is gone", () => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        bag.slot = ItemRegistry.create("sword", scene)

        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("drag", pointer(), 10, 10)

        bag.slot = undefined
        sprite(dragged).emit("drag", pointer(), 10, 10)

        expect(shown.at(-1)).toBe(dragged)
        expect(bag.highlightSlot).toHaveBeenLastCalledWith(undefined)
    })

    it("drops the recipe and the outline on demand (panel closed, pointer left the canvas)", () => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        bag.slot = ItemRegistry.create("bow", scene)

        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("drag", pointer(), 10, 10)
        dragged.dropMergePreview()

        expect(shown.at(-1)).toBeNull()
        expect(bag.highlightSlot).toHaveBeenLastCalledWith(undefined)
    })

    it("hides the hover border of another item left mid-drag without dropping the recipe", () => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        const neighbour = ItemRegistry.create("bow", scene)
        bag.slot = neighbour

        // The neighbour lights up by regular hover before the drag threshold is met.
        sprite(neighbour).emit("pointerover", pointer())
        expect(border(neighbour).visible).toBe(true)

        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("drag", pointer(), 10, 10)
        const recipe = shown.at(-1)
        expect(recipe).toBe(creaturePreview(dragged, neighbour))

        sprite(neighbour).emit("pointerout", pointer())
        expect(border(neighbour).visible).toBe(false)
        expect(shown.at(-1)).toBe(recipe)
        // The dragged item keeps its own drag border.
        sprite(dragged).emit("pointerout", pointer())
        expect(border(dragged).visible).toBe(true)
        expect(shown.at(-1)).toBe(recipe)

        sprite(dragged).emit("dragend", pointer())
        expect(border(neighbour).visible).toBe(false)
    })

    it("restores hover tooltips after the drag ends", () => {
        const { scene, bag } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        const other = ItemRegistry.create("bow", scene)

        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("dragend", pointer())
        sprite(other).emit("pointerover", pointer())

        expect(bag.owner).toBeUndefined()
        expect(shown.at(-1)).toBe(other)
    })

    it("treats a canceled touch as no drop: nothing is reordered, stored, equipped or saved", () => {
        const { scene, bag, raw } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        bag.slot = ItemRegistry.create("bow", scene)

        sprite(dragged).emit("dragstart", pointer())
        sprite(dragged).emit("drag", pointer(), 10, 10)
        sprite(dragged).emit("dragend", pointer({ wasCanceled: true }))

        expect(bag.handleSlotDrop).not.toHaveBeenCalled()
        expect(raw.availableItems.add).not.toHaveBeenCalled()
        expect(raw.saveProgress).not.toHaveBeenCalled()
        expect(bag.presentItem).toHaveBeenCalledWith(dragged)
        expect(bag.owner).toBeUndefined()
        expect(shown.at(-1)).toBeNull()
        expect(bag.highlightSlot).toHaveBeenLastCalledWith(undefined)
    })

    it("snaps a canceled drag back onto the creature that holds the item", () => {
        const { scene } = createWorld()
        const dragged = ItemRegistry.create("sword", scene)
        const creature = { items: new Set([dragged]), boardX: 0, boardY: 0, equipItem: vi.fn(), unequipItem: vi.fn() }
            dragged.user = creature as unknown as Creature
            dragged.snapToCreature(dragged.user)
            expect(dragged.sprite.displayWidth).toBe(16)

            sprite(dragged).emit("dragstart", pointer())
            expect(dragged.sprite.displayWidth).toBe(32)
            sprite(dragged).emit("dragend", pointer({ wasCanceled: true }))
            expect(dragged.sprite.displayWidth).toBe(16)

        expect(creature.equipItem).not.toHaveBeenCalled()
        expect(creature.unequipItem).not.toHaveBeenCalled()
        expect(dragged.user).toBe(creature)
    })
})

describe("ItemRegistry.describe", () => {
    it("reads every registered item without constructing any item", () => {
        // Constructing an item draws an id through the global Phaser UUID helper.
        const uuid = vi.fn(() => "id")
        vi.stubGlobal("Phaser", { Utils: { String: { UUID: uuid } } })

        for (const key of ItemRegistry.entries()) {
            const metadata = ItemRegistry.describe(key)

            expect(metadata.key).toBe(key)
            expect(metadata.name.length).toBeGreaterThan(0)
            expect(Object.isFrozen(metadata)).toBe(true)
        }

        expect(uuid).not.toHaveBeenCalled()
        vi.unstubAllGlobals()
    })

    it("gives real items the same display data as their definition", () => {
        vi.stubGlobal("Phaser", { Utils: { String: { UUID: () => "id" } } })
        const { scene } = createWorld()

        for (const key of ItemRegistry.components()) {
            const item = ItemRegistry.create(key, scene)
            const metadata = ItemRegistry.describe(key)

            expect(item.key).toBe(metadata.key)
            expect(item.name).toBe(metadata.name)
            expect(item.descriptionLines).toEqual(metadata.descriptionLines)
        }

        vi.unstubAllGlobals()
    })
})
