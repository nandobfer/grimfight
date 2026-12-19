// Shared Phaser-free doubles for the `InventoryBag` tests.
//
// `InventoryBag` only reaches Phaser through `Phaser.Math.Clamp` at runtime and
// `EventBus` only needs `Phaser.Events.EventEmitter`. Each test file mocks the
// module with `createPhaserMock()` (loaded through a dynamic import inside its
// `vi.mock` factory) so the real class builds in Node without booting the engine.

import { vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import type { ItemInventory } from "../../src/game/systems/Items/ItemInventory"
import { reorderWithinCategory, type InventoryCategory } from "../../src/game/systems/Items/ItemInventoryLayout"

export function createPhaserMock() {
    class FakeRectangle {
        x: number
        y: number
        width: number
        height: number

        constructor(x = 0, y = 0, width = 0, height = 0) {
            this.x = x
            this.y = y
            this.width = width
            this.height = height
        }

        setSize(width: number, height: number) {
            this.width = width
            this.height = height
            return this
        }

        static Contains(rect: { x: number; y: number; width: number; height: number }, x: number, y: number) {
            return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
        }
    }

    class FakeEventEmitter {
        private handlers = new Map<string, Set<(...args: unknown[]) => void>>()

        on(event: string, handler: (...args: unknown[]) => void) {
            const set = this.handlers.get(event) ?? new Set()
            set.add(handler)
            this.handlers.set(event, set)
            return this
        }

        once(event: string, handler: (...args: unknown[]) => void) {
            const wrapper = (...args: unknown[]) => {
                this.off(event, wrapper)
                handler(...args)
            }
            return this.on(event, wrapper)
        }

        off(event: string, handler: (...args: unknown[]) => void) {
            this.handlers.get(event)?.delete(handler)
            return this
        }

        emit(event: string, ...args: unknown[]) {
            const set = this.handlers.get(event)
            if (!set) return false

            for (const handler of [...set]) handler(...args)
            return true
        }

        removeAllListeners(event?: string) {
            if (event) this.handlers.delete(event)
            else this.handlers.clear()
            return this
        }
    }

    return {
        default: {
            Math: {
                Clamp: (value: number, min: number, max: number) => Math.min(Math.max(value, min), max),
            },
            Events: {
                EventEmitter: FakeEventEmitter,
            },
            Geom: {
                Rectangle: FakeRectangle,
            },
        },
        // `EventBus` uses a named import.
        Events: {
            EventEmitter: FakeEventEmitter,
        },
    }
}

/** Arena used by the double, mirroring the scaled background bounds. */
export const REGION = { x: 100, y: 100, width: 420, height: 320 }
export const VIEWPORT = { width: 768, height: 768 }

export type FakeKind = "image" | "text" | "container" | "rectangle" | "graphics"

export interface FakeGameObject {
    kind: FakeKind
    x: number
    y: number
    width: number
    height: number
    displayWidth: number
    displayHeight: number
    visible: boolean
    interactive: boolean
    text: string
    textureKey: string
    destroyed: boolean
    listeners: string[]
    masks: unknown[]
    children: FakeGameObject[]
    /** Drawing calls recorded on graphics doubles, in order. */
    calls: string[]
    /** Arguments of every `strokeRoundedRect` call: x, y, width, height, radius. */
    strokes: number[][]
    hitArea?: { width: number; height: number }
    texture?: { key: string }
    depth: number
    scale: number
    scaleX: number
    add(children: FakeGameObject | FakeGameObject[]): FakeGameObject
    clear(): FakeGameObject
    clearMask(): FakeGameObject
    clearTint(): FakeGameObject
    createGeometryMask(): { destroy: () => void }
    destroy(withChildren?: boolean): FakeGameObject
    disableInteractive(): FakeGameObject
    fillRect(): FakeGameObject
    fillRoundedRect(): FakeGameObject
    fillStyle(): FakeGameObject
    lineBetween(): FakeGameObject
    lineStyle(): FakeGameObject
    off(event: string): FakeGameObject
    on(event: string): FakeGameObject
    setDepth(): FakeGameObject
    setDisplaySize(width: number, height: number): FakeGameObject
    setFillStyle(): FakeGameObject
    setInteractive(): FakeGameObject
    setMask(mask: unknown): FakeGameObject
    setOrigin(): FakeGameObject
    setPosition(x: number, y: number): FakeGameObject
    setRotation(): FakeGameObject
    setScale(): FakeGameObject
    setSize(width: number, height: number): FakeGameObject
    setText(text: string): FakeGameObject
    setTint(): FakeGameObject
    setVisible(visible: boolean): FakeGameObject
    strokeRoundedRect(...args: number[]): FakeGameObject
}

/** Minimal chainable Phaser game object double. */
export function fakeGameObject(kind: FakeKind, x = 0, y = 0): FakeGameObject {
    const object: FakeGameObject = {
        kind,
        x,
        y,
        width: 0,
        height: 0,
        displayWidth: 0,
        displayHeight: 0,
        visible: true,
        // Phaser game objects are only interactive after `setInteractive` runs.
        interactive: false,
        text: "",
        textureKey: "",
        depth: 0,
        scale: 1,
        scaleX: 1,
        destroyed: false,
        listeners: [],
        masks: [],
        children: [],
        calls: [],
        strokes: [],
        add: (children: FakeGameObject | FakeGameObject[]) => {
            for (const child of Array.isArray(children) ? children : [children]) object.children.push(child)
            return object
        },
        clear: () => {
            object.calls.push("clear")
            return object
        },
        clearMask: () => {
            object.masks = []
            return object
        },
        clearTint: () => object,
        createGeometryMask: () => ({ destroy: () => undefined }),
        destroy: (withChildren = false) => {
            // Phaser containers cascade `destroy(true)` into their children.
            if (withChildren) {
                for (const child of object.children) child.destroy(true)
                object.children = []
            }
            object.destroyed = true
            return object
        },
        disableInteractive: () => {
            object.interactive = false
            return object
        },
        fillRect: () => object,
        fillRoundedRect: () => object,
        fillStyle: () => object,
        lineBetween: () => object,
        lineStyle: () => object,
        off: () => object,
        on: (event: string) => {
            object.listeners.push(event)
            return object
        },
        setDepth: (depth: number) => {
            object.depth = depth
            return object
        },
        setDisplaySize: (width: number, height: number) => {
            object.displayWidth = width
            object.displayHeight = height
            object.width = width
            object.height = height
            return object
        },
        setFillStyle: () => object,
        setInteractive: (config?: { hitArea?: { width: number; height: number } }) => {
            object.interactive = true
            if (config && typeof config === "object" && config.hitArea) object.hitArea = config.hitArea
            return object
        },
        setMask: (mask: unknown) => {
            object.masks = mask ? [mask] : []
            return object
        },
        setOrigin: () => object,
        setPosition: (nextX: number, nextY: number) => {
            object.x = nextX
            object.y = nextY
            return object
        },
        setRotation: () => object,
        setScale: (scale: number) => {
            object.scale = scale
            object.scaleX = scale
            return object
        },
        setSize: (width: number, height: number) => {
            object.width = width
            object.height = height
            return object
        },
        setText: (value: string) => {
            object.text = value
            return object
        },
        setTint: () => object,
        setVisible: (value: boolean) => {
            object.visible = value
            return object
        },
        strokeRoundedRect: (...args: number[]) => {
            object.calls.push("strokeRoundedRect")
            object.strokes.push(args)
            return object
        },
    }

    return object
}

export interface FakeItem {
    id: string
    key: string
    category: InventoryCategory
    sprite: FakeGameObject
    border: FakeGameObject
    stored: boolean
    slotPosition?: { x: number; y: number; depth: number }
    refreshDragFeedback: ReturnType<typeof vi.fn>
    dropMergePreview: ReturnType<typeof vi.fn>
    moveToWorldLayer: ReturnType<typeof vi.fn>
}

export function fakeItem(key: string, index: number, category: InventoryCategory = "component"): FakeItem {
    const item: FakeItem = {
        id: `${key}-${index}`,
        key,
        category,
        sprite: fakeGameObject("image"),
        border: fakeGameObject("rectangle"),
        stored: false,
        refreshDragFeedback: vi.fn(),
        dropMergePreview: vi.fn(),
        moveToWorldLayer: vi.fn(),
    }

    item.sprite.textureKey = `texture-${key}`
    item.sprite.texture = { key: `texture-${key}` }

    return Object.assign(item, {
        store: () => {
            item.stored = true
            item.slotPosition = undefined
        },
        showInSlot: (x: number, y: number, depth: number) => {
            item.stored = false
            item.slotPosition = { x, y, depth }
        },
    })
}

export interface FakeTween {
    targets: unknown
    x: number
    y: number
    scale: number
    stopped: boolean
    complete(): void
}

export function createSceneDouble() {
    const created: FakeGameObject[] = []
    const tweens: FakeTween[] = []
    const inputHandlers = new Map<string, Set<(...args: unknown[]) => void>>()
    const activePointer = { x: 0, y: 0, worldX: 0, worldY: 0 }
    const saveProgress = vi.fn()
    const track = (object: FakeGameObject) => {
        created.push(object)
        return object
    }

    const scene = {
        arenaDebug:{appearance:{theme:'dark-dungeon',seed:42}},
        background: { getBounds: () => ({ ...REGION }) },
        cameras: { main: { width: VIEWPORT.width, height: VIEWPORT.height } },
        sys: { game: { device: { os: { android: false, iOS: false } } } },
        add: {
            image: (x: number, y: number, key: string) => {
                const object = track(fakeGameObject("image", x, y))
                object.textureKey = key
                object.texture = { key }
                return object
            },
            text: (x: number, y: number, value: string) => {
                const object = track(fakeGameObject("text", x, y))
                object.text = value
                return object
            },
            container: (x: number, y: number) => track(fakeGameObject("container", x, y)),
            rectangle: () => track(fakeGameObject("rectangle")),
            graphics: () => track(fakeGameObject("graphics")),
        },
        make: { graphics: () => track(fakeGameObject("graphics")) },
        tweens: {
            add: (config: { targets: FakeGameObject; x: number; y: number; scale: number; onComplete?: () => void }): FakeTween => {
                const tween: FakeTween = {
                    targets: config.targets,
                    x: config.x,
                    y: config.y,
                    scale: config.scale,
                    stopped: false,
                    // A real tween only moves its target over time, so the end state is
                    // applied here instead of when the tween is created.
                    complete: () => {
                        if (tween.stopped) return

                        config.targets.x = config.x
                        config.targets.y = config.y
                        config.targets.scale = config.scale
                        config.onComplete?.()
                    },
                }

                tweens.push(tween)
                return tween
            },
            killTweensOf: (target: unknown) => {
                for (const tween of tweens) {
                    if (tween.targets === target) tween.stopped = true
                }
            },
        },
        input: {
            dragDistanceThreshold: 0,
            activePointer,
            setDraggable: () => undefined,
            on: (event: string, handler: (...args: unknown[]) => void) => {
                const set = inputHandlers.get(event) ?? new Set()
                set.add(handler)
                inputHandlers.set(event, set)
            },
            off: (event: string, handler: (...args: unknown[]) => void) => {
                inputHandlers.get(event)?.delete(handler)
            },
        },
        saveProgress,
    }

    /** Fires a scene-level input event (`dragstart`, `dragend`, ...) on the listeners. */
    const emitInput = (event: string, ...args: unknown[]) => {
        for (const handler of [...(inputHandlers.get(event) ?? [])]) handler(...args)
    }

    const listenerCount = () => [...inputHandlers.values()].reduce((total, set) => total + set.size, 0)

    return { scene: scene as unknown as Game, created, tweens, saveProgress, activePointer, emitInput, listenerCount }
}

/**
 * Inventory double that keeps the real ordering rules: items are grouped by their
 * `category` and `reorder` uses the same pure helper as `ItemInventory`.
 */
export function createInventoryDouble(initial: FakeItem[]) {
    let items = [...initial]
    const groups = () => {
        const grouped = { artifact: [] as FakeItem[], completed: [] as FakeItem[], component: [] as FakeItem[] }
        for (const item of items) grouped[item.category].push(item)
        return grouped
    }

    const inventory = {
        get size() {
            return items.length
        },
        snapshot: groups,
        categoryOf: (item: FakeItem) => item.category,
        reorder: vi.fn((id: string, targetIndex: number) => {
            const ordered = reorderWithinCategory(items, id, targetIndex)
            const changed = ordered.some((item, index) => item !== items[index])
            items = ordered
            return changed
        }),
        delete: vi.fn(),
        has: (item: FakeItem) => items.includes(item),
        findById: (id: string) => items.find((item) => item.id === id),
        [Symbol.iterator]: () => items[Symbol.iterator](),
        order: () => items.map((item) => item.id),
    }

    return inventory as unknown as ItemInventory & { reorder: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn>; order: () => string[] }
}

export function bagSprite(created: FakeGameObject[]) {
    const sprite = created.find((object) => object.kind === "image")
    if (!sprite) throw new Error("InventoryBag did not create its bag sprite")

    return sprite
}

export function blocker(created: FakeGameObject[]) {
    const rect = created.find((object) => object.kind === "rectangle")
    if (!rect) throw new Error("InventoryBag did not create its scroll surface")

    return rect
}

export function scrollThumb(created: FakeGameObject[]) {
    const rects = created.filter((object) => object.kind === "rectangle")
    const thumb = rects[rects.length - 1]
    if (!thumb) throw new Error("InventoryBag did not create its scrollbar thumb")

    return thumb
}

export function panelContainer(created: FakeGameObject[]) {
    const panel = created.find((object) => object.kind === "container")
    if (!panel) throw new Error("InventoryBag did not create its panel container")

    return panel
}

export function contentContainer(created: FakeGameObject[]) {
    const containers = created.filter((object) => object.kind === "container")
    const content = containers[containers.length - 1]
    if (!content) throw new Error("InventoryBag did not create its content container")

    return content
}
