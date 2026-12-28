import { registerFixtureVisual } from "../support/fixtureVisual"
// Exercises the real equipment and persistence adapters (Item drag handlers,
// Creature/Character equip code, Character DTOs and the Game phase transition)
// with Phaser replaced by inert doubles. Expectations are derived from fresh
// characters built with the same items, never from balance numbers.

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

const doubles = vi.hoisted(() => {
    type Listener = { fn: (...args: unknown[]) => unknown; ctx?: unknown; once: boolean }

    // Inert stand-in for any Phaser object: callable, constructible and every
    // property is another stand-in. Numeric coercion yields zero.
    const chain = (): unknown => {
        const target = function () {} as unknown as Record<PropertyKey, unknown>
        return new Proxy(target, {
            get(t, prop) {
                if (prop === Symbol.toPrimitive) return () => 0
                if (typeof prop === "symbol" || prop === "then") return undefined
                if (prop in t) return Reflect.get(t, prop)
                const value = chain()
                Reflect.set(t, prop, value)
                return value
            },
            apply: () => chain(),
            construct: () => chain() as object,
        })
    }

    class ChainBase {}
    Object.setPrototypeOf(
        ChainBase.prototype,
        new Proxy(
            {},
            {
                get(_target, prop) {
                    if (typeof prop === "symbol" || prop === "then") return undefined
                    return chain()
                },
            }
        )
    )

    class Emitter extends ChainBase {
        private listeners = new Map<string, Listener[]>()

        on(event: string, fn: (...args: unknown[]) => unknown, ctx?: unknown) {
            this.listeners.set(event, [...(this.listeners.get(event) ?? []), { fn, ctx, once: false }])
            return this
        }

        once(event: string, fn: (...args: unknown[]) => unknown, ctx?: unknown) {
            this.listeners.set(event, [...(this.listeners.get(event) ?? []), { fn, ctx, once: true }])
            return this
        }

        off(event: string, fn?: (...args: unknown[]) => unknown, ctx?: unknown) {
            const kept = (this.listeners.get(event) ?? []).filter((listener) => {
                if (!fn) return false
                return !(listener.fn === fn && (ctx === undefined || listener.ctx === ctx))
            })
            this.listeners.set(event, kept)
            return this
        }

        emit(event: string, ...args: unknown[]) {
            const current = this.listeners.get(event) ?? []
            this.listeners.set(
                event,
                current.filter((listener) => !listener.once)
            )
            current.forEach((listener) => listener.fn.apply(listener.ctx, args))
            return current.length > 0
        }

        listenerCount(event: string) {
            return (this.listeners.get(event) ?? []).length
        }

        removeAllListeners() {
            this.listeners.clear()
            return this
        }
    }

    class FakeSprite extends Emitter {
        x = 0
        y = 0
        active = true
        constructor(public scene: unknown) {
            super()
        }
    }

    class FakeImage extends Emitter {
        visible = true
        destroyed = false
        width = 32
        height = 32
        displayWidth = 32
        displayHeight = 32
        setScale(value: number) {
            this.scaleX = value
            this.displayWidth = this.displayHeight = this.width * value
            return this
        }
        originX = 0.5
        originY = 0.5
        scaleX = 1
        rotation = 0
        depth = 0

        constructor(public x: number, public y: number) {
            super()
        }

        setPosition(x: number, y: number) {
            this.x = x
            this.y = y
            return this
        }

        setVisible(visible: boolean) {
            this.visible = visible
            return this
        }

        setDepth(depth: number) {
            this.depth = depth
            return this
        }

        destroy() {
            if (this.destroyed) return
            this.destroyed = true
            this.emit("destroy")
        }

        getBounds() {
            return { x: this.x, y: this.y, right: this.x, bottom: this.y }
        }
    }

    const root = chain() as Record<string, Record<string, unknown>>
    root.Physics.Arcade = Object.assign(chain() as object, { Sprite: FakeSprite })
    root.Events.EventEmitter = Emitter
    root.Math.Clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
    root.Math.Between = (min: number) => min
    // Item modifier scopes must distinguish the merged item from the other equipped copies.
    let nextId = 0
    root.Utils.String = { UUID: () => `test-${++nextId}` }

    // Several modules read the global `Phaser` while they are imported.
    ;(globalThis as { Phaser?: unknown }).Phaser = root

    return { chain, root, Emitter, FakeImage }
})

vi.mock("phaser", () => {
    const { root } = doubles
    const named = ["Events", "Scene", "Game", "Physics", "Math", "GameObjects", "Geom", "Display", "Input", "Scenes", "Time", "Tweens", "BlendModes", "Utils", "FX", "Structs", "Cameras", "Textures", "Animations", "Loader", "Scale", "Types", "Renderer", "Sound"]
    return {
        default: root,
        AUTO: 0,
        CANVAS: 1,
        ...Object.fromEntries(named.map((key) => [key, root[key]])),
    }
})
afterAll(() => {
    delete (globalThis as { Phaser?: unknown }).Phaser
})

import { Character, type CharacterDto } from "../../src/game/creature/character/Character"
import { Game } from "../../src/game/scenes/Game"
import { Item } from "../../src/game/systems/Items/Item"
import { ItemInventory } from "../../src/game/systems/Items/ItemInventory"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

type FakeImage = InstanceType<typeof doubles.FakeImage>
type Pointer = { x: number; y: number; worldX: number; worldY: number; wasCanceled: boolean }

const STATS = ["attackDamage", "abilityPower", "maxHealth", "armor", "critChance", "attackSpeed", "maxMana", "lifesteal", "manaOnHit", "speed"] as const

function stats(character: Character) {
    return Object.fromEntries(STATS.map((stat) => [stat, character[stat]]))
}

function keys(character: Character) {
    return Array.from(character.items).map((item) => item.key).sort()
}

function sprite(item: Item) {
    return item.sprite as unknown as FakeImage
}

function createWorld() {
    const characters: Character[] = []
    const cells = new Map<number, Character>()
    let savedCharacters: CharacterDto[] = []

    const own: Record<PropertyKey, unknown> = {
        state: "idle",
        // No unit drag is in progress in these scenarios (combat start cancels unit drags first).
        uiGhost: undefined,
        dragFromBoard: new Map(),
        isHydratingSavedRun: false,
        inventory: new ItemInventory(),
        inventoryBag: undefined,
        audioDirector: undefined,
        enemyTeam: { getChildren: () => [] },
        scale: { width: 768, height: 768 },
        // Shared creature animations live in the game-wide manager.
        anims: new FakeAnimationManager(),
        events: new doubles.Emitter(),
        add: Object.assign(doubles.chain() as object, { image: (x: number, y: number) => new doubles.FakeImage(x, y) }),
        grid: Object.assign(doubles.chain() as object, {
            worldToCell: (x: number) => (cells.has(x) ? { col: x, row: 0 } : undefined),
            pointerToClient: () => ({ x: 0, y: 0 }),
            visibleCounterBounds: () => undefined,
        }),
        saveProgress: vi.fn(),
        savePlayerCharacters: vi.fn((dtos: CharacterDto[]) => {
            savedCharacters = dtos
        }),
    }
    own.playerTeam = {
        getChildren: () => characters,
        getCreatureInCell: (col: number) => cells.get(col),
        cancelDrags: () => undefined,
    }

    const scene = new Proxy(Object.assign(Object.create(Game.prototype), own) as Game, {
        get(target, prop, receiver) {
            if (prop in target) return Reflect.get(target, prop, receiver)
            return doubles.chain()
        },
    })

    const team = {
        activeTraits: [],
        augments: new Set(),
        auras: new Set(),
        contains: (candidate: Character) => characters.includes(candidate),
        saveCurrentCharacters: () => scene.savePlayerCharacters(characters.map((character) => character.getDto())),
    }

    let nextCell = 1
    const spawn = (name: string, ...itemKeys: string[]) => {
        registerFixtureVisual(name)
        const character = new Character(scene, name, name)
        ;(character as unknown as { team: typeof team }).team = team
        character.refreshStats()
        characters.push(character)
        cells.set(nextCell, character)
        nextCell += 1
        for (const key of itemKeys) character.equipItem(ItemRegistry.create(key, scene))
        return character
    }

    /** A character that never takes part in the scenario, used to derive expected stats. */
    const reference = (...itemKeys: string[]) => {
        registerFixtureVisual("reference")
        const character = new Character(scene, "reference", `reference-${Math.random()}`)
        ;(character as unknown as { team: typeof team }).team = { ...team, saveCurrentCharacters: () => undefined }
        character.refreshStats()
        for (const key of itemKeys) character.equipItem(ItemRegistry.create(key, scene))
        return character
    }

    /** Rebuilds the characters from the last saved DTOs, like a page reload. */
    const reload = () =>
        savedCharacters.map((dto) => {
            registerFixtureVisual(dto.name)
            const character = new Character(scene, dto.name, dto.id)
            ;(character as unknown as { team: typeof team }).team = { ...team, saveCurrentCharacters: () => undefined }
            character.loadFromDto(dto)
            return character
        })

    const cellOf = (character: Character) => Array.from(cells.entries()).find(([, candidate]) => candidate === character)?.[0] ?? -1
    const pointerAt = (character: Character | undefined, wasCanceled = false): Pointer => {
        const x = character ? cellOf(character) : -1
        return { x, y: 0, worldX: x, worldY: 0, wasCanceled }
    }

    const drag = (item: Item) => sprite(item).emit("dragstart")
    const move = (item: Item, pointer: Pointer, x: number, y: number) => sprite(item).emit("drag", pointer, x, y)
    const drop = (item: Item, pointer: Pointer) => sprite(item).emit("dragend", pointer)

    return { scene, spawn, reference, reload, pointerAt, drag, move, drop, saves: () => (own.savePlayerCharacters as ReturnType<typeof vi.fn>).mock.calls.length }
}

function itemOf(character: Character, key: string) {
    const item = Array.from(character.items).find((candidate) => candidate.key === key)
    if (!item) throw new Error(`${key} not equipped`)
    return item
}

describe("item transfers through the real equipment adapters", () => {
    beforeEach(() => vi.clearAllMocks())

    it("moves only the selected Death Blade contribution and rebuilds it from saved equipment", () => {
        const world = createWorld()
        const a = world.spawn("a", "deathblade", "deathblade")
        const b = world.spawn("b")
        const blade = itemOf(a, "deathblade")
        expect(a.attackDamage).toBeCloseTo(a.baseAttackDamage * 3.2)
        world.drag(blade)
        world.drop(blade, world.pointerAt(b))
        for (const unit of [a, b, ...world.reload()]) {
            expect(keys(unit)).toEqual(["deathblade"])
            expect(unit.attackDamage).toBeCloseTo(unit.baseAttackDamage * 1.95)
        }
        for (let i = 0; i < 3; i++) {
            b.unequipItem(blade)
            expect(b.attackDamage).toBe(b.baseAttackDamage)
            b.equipItem(blade)
            expect(b.attackDamage).toBeCloseTo(b.baseAttackDamage * 1.95)
        }
    })

    it("combines from A to B once, recalculates both and keeps the result after a reload", () => {
        const world = createWorld()
        const a = world.spawn("a", "sword", "warmog")
        const b = world.spawn("b", "sword", "rabadon")
        const moved = itemOf(a, "sword")
        const consumed = itemOf(b, "sword")
        const cleanup = vi.spyOn(moved, "cleanup")
        const resultKey = ItemRegistry.getCombinationResult([moved, consumed])

        world.drag(moved)
        world.drop(moved, world.pointerAt(b))

        expect(keys(a)).toEqual(["warmog"])
        expect(keys(b)).toEqual([resultKey, "rabadon"].sort())
        expect(sprite(moved).destroyed).toBe(true)
        expect(sprite(consumed).destroyed).toBe(true)
        expect(world.scene.inventory.size).toBe(0)

        // Origin: effects and handlers undone; bonuses match a character with what it still holds.
        expect(cleanup).toHaveBeenCalledWith(a)
        expect(a.listenerCount("move")).toBe(a.items.size)
        expect(b.listenerCount("move")).toBe(b.items.size)
        expect(stats(a)).toEqual(stats(world.reference("warmog")))
        expect(stats(b)).toEqual(stats(world.reference(resultKey as string, "rabadon")))

        const [reloadedA, reloadedB] = world.reload()
        expect(keys(reloadedA)).toEqual(keys(a))
        expect(keys(reloadedB)).toEqual(keys(b))
        expect(stats(reloadedB)).toEqual(stats(b))
    })

    it("moves an item between characters with a single owner and fresh bonuses", () => {
        const world = createWorld()
        const a = world.spawn("a", "rod")
        const b = world.spawn("b", "deathblade")
        const rod = itemOf(a, "rod")

        world.drag(rod)
        world.drop(rod, world.pointerAt(b))

        expect(keys(a)).toEqual([])
        expect(rod.user).toBe(b)
        expect(a.listenerCount("move")).toBe(0)
        expect(stats(a)).toEqual(stats(world.reference()))
        expect(stats(b)).toEqual(stats(world.reference("deathblade", "rod")))
        expect(world.reload().map(keys)).toEqual([[], ["deathblade", "rod"]])
    })

    it("keeps Thief's Gloves components apart when the target has other items", () => {
        const world = createWorld()
        const a = world.spawn("a", "gloves")
        const b = world.spawn("b", "gloves", "deathblade")
        const before = { a: stats(a), b: stats(b) }
        const gloves = itemOf(a, "gloves")

        world.drag(gloves)
        world.drop(gloves, world.pointerAt(b))

        expect(keys(a)).toEqual(["gloves"])
        expect(keys(b)).toEqual(["deathblade", "gloves"])
        expect(gloves.user).toBe(a)
        expect(sprite(gloves).destroyed).toBe(false)
        expect({ a: stats(a), b: stats(b) }).toEqual(before)

        const reloaded = world.reload()
        expect(reloaded.map(keys)).toEqual([["gloves"], ["deathblade", "gloves"]])
    })

    it("previews a combination only when the drop would perform it", () => {
        const world = createWorld()
        const tooltips: string[] = []
        const onTooltip = (item: Item | null) => {
            if (item) tooltips.push(item.key)
        }
        EventBus.on("item-tooltip", onTooltip)

        try {
            // Refused: Thief's Gloves would sit next to another item on the target.
            const a = world.spawn("a", "gloves")
            const b = world.spawn("b", "gloves", "deathblade")
            const gloves = itemOf(a, "gloves")
            const refusedKey = ItemRegistry.getCombinationResult([gloves, itemOf(b, "gloves")])

            world.drag(gloves)
            world.move(gloves, world.pointerAt(b), 0, 0)
            expect(refusedKey).toBeTruthy()
            expect(tooltips).not.toContain(refusedKey)
            world.drop(gloves, world.pointerAt(b))
            expect(gloves.user).toBe(a)

            // Allowed: the same preview path announces the result that the drop creates.
            const c = world.spawn("c", "sword")
            const d = world.spawn("d", "sword")
            const sword = itemOf(c, "sword")
            const allowedKey = ItemRegistry.getCombinationResult([sword, itemOf(d, "sword")])

            world.drag(sword)
            world.move(sword, world.pointerAt(d), 0, 0)
            expect(sword.sprite.displayWidth).toBe(32)
            expect(allowedKey).toBe("deathblade")
            expect(tooltips).toContain(allowedKey)
            world.drop(sword, world.pointerAt(d))
            expect(keys(d)).toEqual([allowedKey])
            expect(itemOf(d, "deathblade").sprite.displayWidth).toBe(16)
        } finally {
            EventBus.off("item-tooltip", onTooltip)
        }
    })

    it("clears the preview when the pointer moves from a valid target straight to a refused one", () => {
        const world = createWorld()
        const emitted: (string | null)[] = []
        const onTooltip = (item: Item | null) => emitted.push(item ? item.key : null)
        EventBus.on("item-tooltip", onTooltip)

        try {
            const a = world.spawn("a", "gloves")
            const c = world.spawn("c", "gloves")
            const b = world.spawn("b", "gloves", "deathblade")
            const gloves = itemOf(a, "gloves")
            const resultKey = ItemRegistry.getCombinationResult([gloves, itemOf(c, "gloves")])

            world.drag(gloves)
            world.move(gloves, world.pointerAt(c), 0, 0)
            expect(emitted.at(-1)).toBe(resultKey)

            world.move(gloves, world.pointerAt(b), 0, 0)
            expect(emitted.at(-1)).not.toBe(resultKey)
            expect(emitted.at(-1)).toBe(gloves.key)

            world.drop(gloves, world.pointerAt(b))
            expect(gloves.user).toBe(a)
        } finally {
            EventBus.off("item-tooltip", onTooltip)
        }
    })

    it("keeps a refused artifact under the pointer on a full character", () => {
        const world = createWorld()
        const target = world.spawn("target", "sword", "warmog", "deathblade")
        const artifact = ItemRegistry.create("trinityforce", world.scene)
        world.scene.inventory.add(artifact)
        world.drag(artifact)
        world.move(artifact, world.pointerAt(target), 302, 398)
        expect(sprite(artifact)).toMatchObject({ x: 302, y: 398, displayWidth: 32 })
        world.drop(artifact, world.pointerAt(target))
        expect(world.scene.inventory.has(artifact)).toBe(true)
        expect(keys(target)).toEqual(["deathblade", "sword", "warmog"])
    })

    it("snaps a valid merge even when the target has all three slots occupied", () => {
        const world = createWorld()
        const target = world.spawn("target", "sword", "warmog", "deathblade")
        target.boardX = 300
        target.boardY = 400
        const sword = ItemRegistry.create("sword", world.scene)
        world.scene.inventory.add(sword)
        world.drag(sword)
        world.move(sword, world.pointerAt(target), 302, 398)
        expect(sprite(sword).displayWidth).toBe(32)
        expect(sprite(sword).y).toBeGreaterThan(target.boardY)
        world.drop(sword, world.pointerAt(target))
        expect(world.scene.inventory.has(sword)).toBe(false)
        expect(keys(target)).toEqual(["deathblade", "deathblade", "warmog"])
    })

    it("returns an item refused by a full target to its character", () => {
        const world = createWorld()
        const a = world.spawn("a", "rod")
        const b = world.spawn("b", "deathblade", "rabadon", "warmog")
        const before = { a: stats(a), b: stats(b) }
        const rod = itemOf(a, "rod")

        world.drag(rod)
        world.drop(rod, world.pointerAt(b))

        expect(rod.user).toBe(a)
        expect(keys(a)).toEqual(["rod"])
        expect(keys(b)).toEqual(["deathblade", "rabadon", "warmog"])
        expect(world.scene.inventory.has(rod)).toBe(false)
        expect({ a: stats(a), b: stats(b) }).toEqual(before)
    })

    it("ignores a drop cancelled by the system over a valid recipe", () => {
        const world = createWorld()
        const a = world.spawn("a", "sword")
        const b = world.spawn("b", "sword")
        const before = { a: stats(a), b: stats(b) }
        const sword = itemOf(a, "sword")
        const saves = world.saves()

        world.drag(sword)
        world.drop(sword, world.pointerAt(b, true))

        expect(keys(a)).toEqual(["sword"])
        expect(keys(b)).toEqual(["sword"])
        expect(sprite(sword).destroyed).toBe(false)
        expect({ a: stats(a), b: stats(b) }).toEqual(before)
        expect(world.saves()).toBe(saves)
    })
})

describe("combat starting in the middle of an item gesture", () => {
    it("restores every dragged item, ignores the late release and works again while preparing", () => {
        const world = createWorld()
        const a = world.spawn("a", "sword")
        const b = world.spawn("b", "sword")
        const equipped = itemOf(a, "sword")
        const held = ItemRegistry.create("rod", world.scene)
        world.scene.inventory.add(held)
        const onOwner = { x: sprite(equipped).x, y: sprite(equipped).y }

        world.drag(equipped)
        world.drag(held)
        world.move(equipped, world.pointerAt(b), 500, 500)
        world.move(held, world.pointerAt(b), 600, 600)

        world.scene.changeState("fighting")

        // Restored right away: the equipped item is back on its owner, the held one hidden in the bag.
        expect({ x: sprite(equipped).x, y: sprite(equipped).y }).toEqual(onOwner)
        expect(sprite(equipped).visible).toBe(true)
        expect(sprite(held).visible).toBe(false)

        // Moving and releasing after the transition changes nothing.
        world.move(equipped, world.pointerAt(undefined), 700, 700)
        world.move(held, world.pointerAt(undefined), 700, 700)
        expect({ x: sprite(equipped).x, y: sprite(equipped).y }).toEqual(onOwner)
        expect(sprite(held).x).not.toBe(700)

        world.drop(equipped, world.pointerAt(b))
        world.drop(held, world.pointerAt(b))
        expect(keys(a)).toEqual(["sword"])
        expect(keys(b)).toEqual(["sword"])
        expect(world.scene.inventory.has(held)).toBe(true)

        // A new gesture during combat and the character sheet click are both refused.
        world.drag(equipped)
        world.drop(equipped, world.pointerAt(undefined))
        expect(a.requestUnequip(equipped)).toBe(false)
        expect(keys(a)).toEqual(["sword"])
        expect(world.scene.inventory.has(equipped)).toBe(false)

        // Back to the preparation, the same gesture works again.
        const resultKey = ItemRegistry.getCombinationResult([equipped, itemOf(b, "sword")])
        world.scene.changeState("idle")
        world.drag(equipped)
        world.drop(equipped, world.pointerAt(b))
        expect(keys(a)).toEqual([])
        expect(keys(b)).toEqual([resultKey])
    })
})
