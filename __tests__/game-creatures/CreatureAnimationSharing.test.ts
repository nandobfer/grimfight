import { afterEach, describe, expect, it, vi } from "vitest"

// Every registered character and monster is built on the Phaser runtime stub with one
// game-wide animation manager, as in the running game.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EvilFanatic } from "../../src/game/creature/monsters/EvilFanatic"
import { Mantis } from "../../src/game/creature/monsters/Mantis"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LEGACY_ATTACK_ACTIONS, LEGACY_ATTACK_SHEETS } from "../../src/game/creature/visual/LegacyAttackSheets"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const characters = CharacterRegistry.getAllRegistered()
const monsters = MonsterRegistry.names()
const directions = ["up", "left", "down", "right"]

type Builder = (scene: Game) => Creature
const builders: [string, Builder][] = [
    ...characters.map((name): [string, Builder] => [`character ${name}`, (scene) => CharacterRegistry.create(name, scene, `${name}-${Math.random()}`)]),
    ...monsters.map((name): [string, Builder] => [`monster ${name}`, (scene) => MonsterRegistry.create(name, scene)]),
]

/** Lets a test see what each sprite asks `play` for (the stub sprite has no local animations). */
function observePlays(creature: Creature) {
    const plays: Phaser.Types.Animations.PlayAnimationConfig[] = []
    Object.assign(creature, {
        anims: { get: () => null },
        play: (config: Phaser.Types.Animations.PlayAnimationConfig) => {
            plays.push(config)
            return creature
        },
    })
    return plays
}

function snapshot(manager: FakeAnimationManager) {
    return [...manager.animations.values()].map((animation) => JSON.stringify(animation))
}

afterEach(() => vi.restoreAllMocks())

describe("copies of a visual share its animation definitions", () => {
    it.each(builders)("%s: more copies never create more definitions", (_label, build) => {
        const { scene, anims } = createCreatureScene()

        build(scene)
        const afterFirst = anims.createCalls
        const definitions = snapshot(anims)
        build(scene)
        build(scene)

        expect(afterFirst).toBeGreaterThan(0)
        expect(anims.createCalls).toBe(afterFirst)
        expect(snapshot(anims)).toEqual(definitions)
    })

    it("every registered creature fits in one game without key conflicts, and a second wave adds nothing", () => {
        const { scene, anims } = createCreatureScene()

        for (const [, build] of builders) build(scene)
        const afterFirstWave = anims.createCalls
        for (const [, build] of builders) build(scene)

        expect(anims.createCalls).toBe(afterFirstWave)
    })

    it("special variants keep their own keys (Helyna forms, large legacy attacks, Arthas, Lalatina and Freud atlases, slime, monster attack alias)", () => {
        const { scene, anims } = createCreatureScene()
        for (const name of ["helyna", "statikk", "freud", "arthas", "lalatina"]) CharacterRegistry.create(name, scene, name)
        for (const name of ["slime", "demonic", "skeleton_pyromancer"]) MonsterRegistry.create(name, scene)

        for (const direction of directions) {
            expect(anims.exists(creatureAnimationKey("druid_bear", "walking", direction))).toBe(true)
            expect(anims.exists(creatureAnimationKey("druid_cat", "walking", direction))).toBe(true)
            expect(anims.exists(creatureAnimationKey("helyna", "walking", direction))).toBe(true)
            expect(anims.exists(creatureAnimationKey("slime", "casting", direction))).toBe(true)
        }
        expect(anims.get(creatureAnimationKey("statikk", "attacking2", "down")).frames[0].textureKey).toBe("statikk_attacking")
        // Atlas characters that replaced a large legacy attack sheet play both rig attacks, never the sheet.
        // A reverted one (entry removed from RIG_ATLAS_MIGRATIONS) plays its legacy sheet again.
        for (const sheet of LEGACY_ATTACK_SHEETS) {
            const name = sheet.creature
            if (rigAtlasMigration(name)) {
                for (const action of ["attacking1", "attacking2"]) {
                    expect(anims.get(creatureAnimationKey(name, action, "down")).frames[0].textureKey).toBe(name)
                }
                // A single-row sheet names its own action, which the atlas never creates.
                if (!sheet.rows) expect(anims.exists(creatureAnimationKey(name, sheet.action, "down"))).toBe(false)
            } else {
                for (const action of sheet.rows ? LEGACY_ATTACK_ACTIONS : [sheet.action]) {
                    expect(anims.get(creatureAnimationKey(name, action, "down")).frames[0].textureKey).toBe(sheet.textureKey)
                }
            }
        }
        expect(anims.exists(creatureAnimationKey("skeleton_pyromancer", "attacking", "down"))).toBe(true)
    })

    // Mantis and EvilFanatic are the RagnarokMonster subclasses; they are built here directly
    // (their registration stays commented out, so they never join the encounter pool).
    it.each([
        ["mantis", (scene: Game) => new Mantis(scene), [["idle", 9, true], ["walking", 9, false], ["attacking", 9, false]]],
        ["evil_fanatic", (scene: Game) => new EvilFanatic(scene), [["idle", 7, true], ["walking", 7, false], ["attacking1", 7, false]]],
    ] as const)("Ragnarok %s: paired directions, yoyo and shared definitions", (name, build, actions) => {
        const { scene, anims } = createCreatureScene()

        build(scene)
        const afterFirst = anims.createCalls
        build(scene)

        expect(afterFirst).toBeGreaterThan(0)
        expect(anims.createCalls).toBe(afterFirst)
        for (const [action, totalFramesPerRow, yoyo] of actions) {
            const frames = (direction: string) => anims.get(creatureAnimationKey(name, action, direction)).frames
            // Each spritesheet row serves a pair of directions (flipped at runtime).
            expect(frames("right")).toEqual(frames("down"))
            expect(frames("left")).toEqual(frames("up"))
            expect(Number(frames("up")[0].textureFrame)).toBe(Number(frames("down")[0].textureFrame) + totalFramesPerRow)
            for (const direction of directions) expect(anims.get(creatureAnimationKey(name, action, direction)).yoyo).toBe(yoyo)
        }
    })

    it("after a scene restart, new creatures reuse the game-wide definitions and keep playing them", () => {
        // Phaser hands every scene the game's AnimationManager: a restart keeps it.
        const { scene: before, anims } = createCreatureScene()
        const veterans = [MonsterRegistry.create("skeleton", before), CharacterRegistry.create(characters[0], before, "veteran")]
        const definitions = snapshot(anims)
        const created = anims.createCalls
        for (const creature of veterans) creature.destroy()

        const { scene: after } = createCreatureScene({ anims })
        const fresh = MonsterRegistry.create("skeleton", after)
        CharacterRegistry.create(characters[0], after, "fresh")
        const plays = observePlays(fresh)
        const key = creatureAnimationKey("skeleton", "attacking1", "down")
        fresh.onAnimationFrame(key, 1, () => undefined)

        expect(anims.createCalls).toBe(created)
        expect(snapshot(anims)).toEqual(definitions)
        expect(plays).toHaveLength(1)
        expect(plays[0].key).toBe(key)
        expect(plays[0].frameRate).toBe(anims.get(key).frames.length * fresh.getAttackingSpeed())
    })

    it("destroying one copy keeps the definitions for the others", () => {
        const { scene, anims } = createCreatureScene()
        const first = MonsterRegistry.create("skeleton", scene)
        MonsterRegistry.create("skeleton", scene)
        const before = snapshot(anims)

        first.destroy()

        expect(snapshot(anims)).toEqual(before)
        expect(anims.exists(creatureAnimationKey("skeleton", "walking", "down"))).toBe(true)
    })

    it("each copy plays the shared attack at its own speed without changing the shared definition", () => {
        const { scene, anims } = createCreatureScene()
        const slow = MonsterRegistry.create("skeleton", scene)
        const fast = MonsterRegistry.create("skeleton", scene)
        const slowPlays = observePlays(slow)
        const fastPlays = observePlays(fast)
        slow.attackSpeed = 1
        fast.attackSpeed = 2
        const key = creatureAnimationKey("skeleton", "attacking1", "down")
        const shared = JSON.stringify(anims.get(key))

        slow.onAnimationFrame(key, 1, () => undefined)
        fast.onAnimationFrame(key, 1, () => undefined)

        expect(slowPlays).toHaveLength(1)
        expect(fastPlays).toHaveLength(1)
        expect(slowPlays[0].key).toBe(key)
        expect(fastPlays[0].key).toBe(key)
        expect(fastPlays[0].frameRate).toBe((slowPlays[0].frameRate ?? 0) * 2)
        expect(slowPlays[0].repeat).toBe(0)
        expect(JSON.stringify(anims.get(key))).toBe(shared)
    })

    it("each copy listens to its own animation events", () => {
        const { scene } = createCreatureScene()
        const first = MonsterRegistry.create("skeleton", scene)
        const second = MonsterRegistry.create("skeleton", scene)
        observePlays(first)
        observePlays(second)
        const key = creatureAnimationKey("skeleton", "attacking1", "down")
        const hits: string[] = []
        const cleanups: string[] = []

        first.onAnimationFrame(key, 2, () => hits.push("first"), () => cleanups.push("first"))
        second.onAnimationFrame(key, 2, () => hits.push("second"), () => cleanups.push("second"))
        first.emit("animationupdate", { key }, { index: 2 })
        first.emit("animationcomplete")

        expect(hits).toEqual(["first"])
        expect(cleanups).toEqual(["first"])

        second.emit("animationupdate", { key }, { index: 2 })
        second.emit("animationstop")
        expect(hits).toEqual(["first", "second"])
        expect(cleanups).toEqual(["first", "second"])
    })

    it("a missing animation lands the action and releases the unit instead of leaving it stuck", () => {
        const { scene } = createCreatureScene()
        const monster = MonsterRegistry.create("skeleton", scene)
        const plays = observePlays(monster)
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
        const steps: string[] = []

        monster.onAnimationFrame("skeleton-missing-down", 1, () => steps.push("callback"), () => steps.push("cleanup"))

        expect(steps).toEqual(["callback", "cleanup"])
        expect(plays).toHaveLength(0)
        expect(warn).toHaveBeenCalled()
    })
})
