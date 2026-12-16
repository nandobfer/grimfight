import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// Rig atlas pilots (GRI-36) built for real on the Phaser runtime stub, next to creatures that keep
// their legacy visuals, sharing one game-wide animation manager as in the running game.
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
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasPaths, RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import type { Helyna } from "../../src/game/creature/classes/Helyna"
import { ShapeshiftCreatureVisualDefinition } from "../../src/game/creature/visual/ShapeshiftCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const pilots = RIG_ATLAS_MIGRATIONS.filter((migration) => !migration.forms).map((migration) => migration.name)

function atlasOf(name: string): JsonAtlasData {
    const migration = RIG_ATLAS_MIGRATIONS.find((entry) => entry.name === name || entry.forms?.includes(name))!
    const { atlasPath } = rigAtlasPaths(name, migration.kind, migration.legacy)
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", atlasPath), "utf8")) as JsonAtlasData
}

function build(name: string, scene: Game): Creature {
    const migration = RIG_ATLAS_MIGRATIONS.find((entry) => entry.name === name)
    if (migration?.kind === "monster" || MonsterRegistry.names().includes(name)) return MonsterRegistry.create(name, scene)
    return CharacterRegistry.create(name, scene, `${name}-${Math.random()}`)
}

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

function definitions(manager: FakeAnimationManager) {
    return [...manager.animations.values()].map((animation) => JSON.stringify(animation))
}

afterEach(() => vi.restoreAllMocks())

describe("rig atlas pilots in the game (GRI-36)", () => {
    it.each(pilots)("%s is registered with its rig atlas, a full-size initial frame and its own texture key", (name) => {
        const visual = CreatureVisualRegistry.get(name)
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe(name)
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)
        expect(atlasOf(name).frames[RIG_ATLAS_INITIAL_FRAME].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("pilots and legacy creatures fight in one game: every animation exists, keys never collide, repeats add nothing", () => {
        const { scene, anims } = createCreatureScene()
        const roster = ["dranho", "iago", "zombie", "helyna", "arthas", "fandral", "skeleton", "slime"]

        for (const name of roster) build(name, scene)
        const afterFirst = anims.createCalls
        const shared = definitions(anims)
        for (const name of roster) build(name, scene)
        for (let copy = 0; copy < 3; copy++) {
            build("zombie", scene)
            build("iago", scene)
        }

        expect(anims.createCalls).toBe(afterFirst)
        expect(definitions(anims)).toEqual(shared)
        for (const name of pilots) {
            for (const action of actions) {
                for (const direction of directions) {
                    const animation = anims.get(creatureAnimationKey(name, action, direction))
                    expect(animation, `${name} ${action} ${direction}`).toBeDefined()
                    // Every frame comes from the pilot's own atlas texture.
                    expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set([name]))
                }
            }
        }
        expect(anims.exists(creatureAnimationKey("skeleton", "walking", "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("slime", "casting", "down"))).toBe(true)
    })

    it.each(pilots)("%s lands each attack exactly once, on the impact frame its atlas declares", (name) => {
        const { scene } = createCreatureScene()
        const creature = build(name, scene)
        const impacts = getJsonAtlasImpactFrames(atlasOf(name))

        for (const action of ["attacking1", "attacking2"] as const) {
            const impactFrame = impacts.get(action)!
            expect(creature.getAttackAnimationImpactFrame(action)).toBe(impactFrame)

            const plays = observePlays(creature)
            const key = creatureAnimationKey(name, action, "down")
            const frameCount = scene.anims.get(key).frames.length
            const hits: number[] = []
            creature.onAnimationFrame(key, creature.getAttackAnimationImpactFrame(action), () => hits.push(1))
            for (let index = 1; index <= frameCount; index++) creature.emit("animationupdate", { key }, { index })
            creature.emit("animationcomplete")

            expect(hits).toEqual([1])
            expect(plays[0].frameRate).toBe(frameCount * creature.getAttackingSpeed())
        }
    })

    it("a boss zombie grows without creating its own animations or texture", () => {
        const { scene, anims } = createCreatureScene()
        const regular = MonsterRegistry.create("zombie", scene) as Monster
        const created = anims.createCalls
        const boss = MonsterRegistry.create("zombie", scene) as Monster
        boss.makeBoss(regular.challengeRating * 4)

        expect(boss.baseScale).toBeGreaterThan(regular.baseScale)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("zombie")?.textureKey).toBe("zombie")
    })
})

describe("Helyna's form visuals in combat", () => {
    const registered = CreatureVisualRegistry.get("helyna")!
    afterEach(() => CreatureVisualRegistry.register("helyna", registered))

    it.each([false, true])("switches as one visual family (legacy: %s)", (legacy) => {
        expect(registered).toBeInstanceOf(ShapeshiftCreatureVisualDefinition)
        CreatureVisualRegistry.register("helyna", migratedCreatureVisual("helyna", new Set(legacy ? ["helyna"] : [])))
        const { scene, anims } = createCreatureScene()
        const helyna = build("helyna", scene) as Helyna
        helyna.refreshStats()
        const scale = helyna.scale
        const texture = vi.fn(() => helyna)
        Object.assign(helyna, { setTexture: texture })
        const plays = observePlays(helyna)
        const shift = Reflect.get(helyna, "shapeshift").bind(helyna) as (form: string, multiplier: number) => void
        const revert = Reflect.get(helyna, "returnToHuman").bind(helyna) as () => void
        const switchFrame = legacy ? undefined : RIG_ATLAS_INITIAL_FRAME
        const created = anims.createCalls
        build("helyna", scene)
        expect(anims.createCalls).toBe(created)

        for (const name of ["helyna", "druid_bear", "druid_cat"]) {
            for (const action of actions) for (const direction of directions) {
                expect(anims.exists(creatureAnimationKey(name, action, direction))).toBe(!legacy || action !== "casting")
            }
        }
        const action = "attacking1"
        const humanImpact = helyna.getAttackAnimationImpactFrame(action)
        for (const form of ["bear", "cat"]) {
            const key = `druid_${form}`
            shift(form, 1)
            expect(texture).toHaveBeenLastCalledWith(key, switchFrame)
            expect(helyna.scale).toBeCloseTo(scale * (form === "bear" ? 1.5 : 1))
            expect(helyna.getAnimationTextureName()).toBe(key)
            const declared = legacy ? humanImpact : getJsonAtlasImpactFrames(atlasOf(key)).get(action)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(declared)

            // A distinct frame proves the scope, independently of the current assets sharing a timeline.
            const scopedImpact = humanImpact - 1
            helyna.setAttackAnimationImpactFrame(action, scopedImpact, key)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(scopedImpact)
            const animation = creatureAnimationKey(key, action, helyna.facing)
            const hit = vi.fn()
            helyna.onAnimationFrame(animation, helyna.getAttackAnimationImpactFrame(action), hit)
            expect(plays.at(-1)?.key).toBe(animation)
            for (let index = 1; index <= anims.get(animation).frames.length; index++) helyna.emit("animationupdate", { key: animation }, { index })
            helyna.emit("animationcomplete")
            expect(hit).toHaveBeenCalledOnce()

            revert()
            expect(texture).toHaveBeenLastCalledWith("helyna", switchFrame)
            expect(helyna.scale).toBeCloseTo(scale)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(humanImpact)
        }
        expect(helyna.getAttackAnimationImpactFrame("unconfigured")).toBe(helyna.attackAnimationImpactFrame)
    })

    it.each([undefined, { frames: {} }])("fails explicitly when the jaguar atlas lacks animation metadata (%j)", (replacement) => {
        const { scene } = createCreatureScene()
        const read = scene.cache.json.get.bind(scene.cache.json)
        vi.spyOn(scene.cache.json, "get").mockImplementation((key) => key === "druid_cat-atlas-data" ? replacement : read(key))
        expect(() => build("helyna", scene)).toThrow('Atlas animation metadata not found for "druid_cat"')
    })

    it("registers a different atlas impact for a form without overwriting Helyna's", () => {
        const { scene } = createCreatureScene()
        const read = scene.cache.json.get.bind(scene.cache.json)
        const bear = atlasOf("druid_bear")
        const action = "attacking1"
        const humanImpact = getJsonAtlasImpactFrames(atlasOf("helyna")).get(action)!
        const bearImpact = humanImpact - 1
        for (const direction of directions) bear.clips![`${action}_${direction}`]!.impactFrame = bearImpact
        vi.spyOn(scene.cache.json, "get").mockImplementation((key) => key === "druid_bear-atlas-data" ? bear : read(key))

        const helyna = build("helyna", scene) as Helyna
        expect(helyna.getAttackAnimationImpactFrame(action)).toBe(humanImpact)
        helyna.druidForm = "bear"
        expect(helyna.getAttackAnimationImpactFrame(action)).toBe(bearImpact)
    })
})

describe("returning a pilot to its legacy visual (GRI-36)", () => {
    const registered = new Map(pilots.map((name) => [name, CreatureVisualRegistry.get(name)!]))
    afterEach(() => {
        for (const [name, visual] of registered) CreatureVisualRegistry.register(name, visual)
    })

    it("picks the legacy SVG or LPC visual only for the creatures chosen", () => {
        const legacy = new Set(["iago", "zombie"])
        expect(migratedCreatureVisual("dranho", legacy)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(migratedCreatureVisual("iago", legacy)).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const zombie = migratedCreatureVisual("zombie", legacy)
        expect(zombie).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(zombie).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(zombie.textureKey).toBe("zombie")
    })

    it("a legacy zombie plays the LPC rows again (no casting row) under the same keys", () => {
        CreatureVisualRegistry.register("zombie", migratedCreatureVisual("zombie", new Set(["zombie"])))
        const { scene, anims } = createCreatureScene()
        MonsterRegistry.create("zombie", scene)

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("zombie", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("zombie", "casting", "down"))).toBe(false)
        expect(anims.get(creatureAnimationKey("zombie", "walking", "down")).frames).toHaveLength(LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === "walking")!.usedFramesPerRow)
    })

    it("a saved Iago comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("iago", scene, "iago-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()
        expect(Object.keys(dto).sort()).toEqual(["abilityDescription", "baseCritDamageMultiplier", "boardX", "boardY", "id", "items", "level", "name"])

        CreatureVisualRegistry.register("iago", migratedCreatureVisual("iago", new Set(["iago"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("iago", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
