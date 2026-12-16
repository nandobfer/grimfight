import { describe, expect, it } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey, ensureCreatureAnimation, type CreatureAnimationManager } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import type { JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { ProceduralCreatureVisualDefinition } from "../../src/game/creature/visual/ProceduralCreatureVisualDefinition"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

function asManager(manager: FakeAnimationManager): CreatureAnimationManager {
    return manager as unknown as CreatureAnimationManager
}

function walking(manager: FakeAnimationManager, identifier = "nala", repeat = -1) {
    return ensureCreatureAnimation(asManager(manager), {
        key: creatureAnimationKey(identifier, "walking", "down"),
        frames: manager.generateFrameNumbers("nala", { start: 36, end: 44 }),
        frameRate: 10,
        repeat,
    })
}

/** The part of a creature the atlas and procedural definitions read. */
function visualHost(name: string, anims: FakeAnimationManager, json?: JsonAtlasData) {
    const impactFrames = new Map<string, number>()
    return {
        name,
        scene: { anims, cache: { json: { get: () => json } } },
        setAttackAnimationImpactFrame: (animation: string, frame: number) => impactFrames.set(animation, frame),
        setVisualFeetRow: () => undefined,
    } as unknown as Creature
}

describe("shared creature animations", () => {
    it("creates a definition once per key and hands the same one to every copy", () => {
        const manager = new FakeAnimationManager()

        const first = walking(manager)
        const second = walking(manager)
        const third = walking(manager)

        expect(manager.createCalls).toBe(1)
        expect(second).toBe(first)
        expect(third).toBe(first)
    })

    it("throws when a key is reused with another configuration", () => {
        const manager = new FakeAnimationManager()
        walking(manager)

        expect(() => walking(manager, "nala", 0)).toThrow(/different configuration/)
        expect(manager.createCalls).toBe(1)
    })

    it("refuses to take over a key created elsewhere with another configuration", () => {
        const manager = new FakeAnimationManager()
        manager.create({ key: creatureAnimationKey("nala", "walking", "down"), frames: [{ key: "fx", frame: 0 }], frameRate: 15, repeat: 0 })

        expect(() => walking(manager)).toThrow(/different configuration/)
    })

    it("gives each identifier (variant) its own key", () => {
        const manager = new FakeAnimationManager()

        const human = walking(manager, "helyna")
        const bear = walking(manager, "druid_bear")

        expect(human).not.toBe(bear)
        expect(manager.createCalls).toBe(2)
        expect(manager.exists("helyna-walking-down")).toBe(true)
        expect(manager.exists("druid_bear-walking-down")).toBe(true)
    })

    it("reuses definitions after a scene restart and registers again in a new game", () => {
        const manager = new FakeAnimationManager()
        const before = walking(manager)
        // A scene restart keeps the game-wide manager.
        const afterRestart = walking(manager)
        const newGame = new FakeAnimationManager()
        const inNewGame = walking(newGame)

        expect(afterRestart).toBe(before)
        expect(manager.createCalls).toBe(1)
        expect(newGame.createCalls).toBe(1)
        expect(inNewGame).not.toBe(before)
    })

    it("detects a key replaced by another system after a removal, instead of trusting the old signature", () => {
        const manager = new FakeAnimationManager()
        walking(manager)
        manager.remove("nala-walking-down")
        manager.create({ key: "nala-walking-down", frames: [{ key: "fx", frame: 3 }], frameRate: 10, repeat: -1 })

        expect(() => walking(manager)).toThrow(/different configuration/)
    })

    it("accepts a compatible replacement after a removal and hands out the live instance", () => {
        const manager = new FakeAnimationManager()
        const original = walking(manager)
        manager.remove("nala-walking-down")
        manager.create({
            key: "nala-walking-down",
            frames: manager.generateFrameNumbers("nala", { start: 36, end: 44 }),
            frameRate: 10,
            repeat: -1,
        })

        const current = walking(manager)

        expect(current).not.toBe(original)
        expect(current).toBe(manager.get("nala-walking-down"))
    })

    it("recreates a definition that was removed from the manager", () => {
        const manager = new FakeAnimationManager()
        walking(manager)
        manager.remove("nala-walking-down")

        walking(manager)

        expect(manager.createCalls).toBe(2)
    })
})

describe("visual definitions register in the game-wide manager", () => {
    it("procedural textures: one definition per action and direction, shared by copies", () => {
        const manager = new FakeAnimationManager()
        const visual = new ProceduralCreatureVisualDefinition({ textureKey: "test-slime", drawFrame: () => undefined })

        visual.createAnimations(visualHost("test-slime", manager))
        const afterFirst = manager.createCalls
        visual.createAnimations(visualHost("test-slime", manager))
        visual.createAnimations(visualHost("test-slime", manager))

        expect(afterFirst).toBeGreaterThan(0)
        expect(manager.createCalls).toBe(afterFirst)
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
            for (const direction of ["up", "left", "down", "right"]) {
                expect(manager.exists(creatureAnimationKey("test-slime", action, direction))).toBe(true)
            }
        }
    })

    it("JSON atlas: one definition per atlas animation, shared by copies", () => {
        const manager = new FakeAnimationManager()
        const atlas: JsonAtlasData = {
            frames: {
                idle_down_0: { frame: { x: 0, y: 0, w: 64, h: 64 } },
                idle_down_1: { frame: { x: 64, y: 0, w: 64, h: 64 } },
                walking_left_0: { frame: { x: 0, y: 64, w: 64, h: 64 } },
            },
            animations: { idle_down: ["idle_down_0", "idle_down_1"], walking_left: ["walking_left_0"] },
            meta: { framerate: 12 },
        }
        const visual = JsonAtlasCreatureVisualDefinition.character("atlas-hero")

        visual.createAnimations(visualHost("atlas-hero", manager, atlas))
        visual.createAnimations(visualHost("atlas-hero", manager, atlas))

        expect(manager.createCalls).toBe(2)
        expect(manager.get("atlas-hero-idle-down").frames.map((frame) => frame.textureFrame)).toEqual(["idle_down_0", "idle_down_1"])
        expect(manager.exists("atlas-hero-walking-left")).toBe(true)
    })
})
