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
import { RIG_ATLAS_MIGRATIONS, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SHOOT_CAST, LPC_SPELLCAST_ATTACK, LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const pilots = RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)

function atlasOf(name: string): JsonAtlasData {
    const migration = RIG_ATLAS_MIGRATIONS.find((entry) => entry.name === name)!
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths(migration).atlasPath), "utf8")) as JsonAtlasData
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
        // Migrated creatures next to legacy ones, including an LPC skeleton variant (same family as the atlas skeleton).
        const roster = [...pilots, "arthas", "fandral", "armored_skeleton", "slime"]

        for (const name of roster) build(name, scene)
        const afterFirst = anims.createCalls
        const shared = definitions(anims)
        for (const name of roster) build(name, scene)
        for (let copy = 0; copy < 3; copy++) {
            build("zombie", scene)
            build("iago", scene)
            build("skeleton", scene)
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
        const variantWalk = anims.get(creatureAnimationKey("armored_skeleton", "walking", "down"))
        expect(new Set(variantWalk.frames.map((frame) => frame.textureKey))).toEqual(new Set(["armored_skeleton"]))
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

    it.each(RIG_ATLAS_MIGRATIONS.filter((migration) => migration.kind === "monster").map((migration) => migration.name))(
        "a boss %s grows without creating its own animations or texture",
        (name) => {
            const { scene, anims } = createCreatureScene()
            const regular = MonsterRegistry.create(name, scene) as Monster
            const created = anims.createCalls
            const boss = MonsterRegistry.create(name, scene) as Monster
            boss.makeBoss(regular.challengeRating * 4)

            expect(boss.baseScale).toBeGreaterThan(regular.baseScale)
            expect(anims.createCalls).toBe(created)
            expect(CreatureVisualRegistry.get(name)?.textureKey).toBe(name)
        }
    )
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

// While Banguela is migrated; without his entry he is covered by BanguelaMigrationRemoval.test.ts.
describe.runIf(Boolean(rigAtlasMigration("banguela")))("Banguela with its rig atlas or its legacy LPC sheet (GRI-59)", () => {
    const registered = CreatureVisualRegistry.get("banguela")!
    afterEach(() => CreatureVisualRegistry.register("banguela", registered))

    function attackOnce(creature: Creature, action: string, scene: Game) {
        const plays = observePlays(creature)
        const key = creatureAnimationKey("banguela", action, creature.facing)
        const frameCount = scene.anims.get(key).frames.length
        const hits: number[] = []
        creature.onAnimationFrame(key, creature.getAttackAnimationImpactFrame(action), () => hits.push(1))
        for (let index = 1; index <= frameCount; index++) creature.emit("animationupdate", { key }, { index })
        creature.emit("animationcomplete")
        return { hits, plays, frameCount }
    }

    it("with the atlas he plays the two standard attacks, each landing once on its atlas impact frame", () => {
        const { scene, anims } = createCreatureScene()
        const creature = build("banguela", scene)
        const impacts = getJsonAtlasImpactFrames(atlasOf("banguela"))

        expect(anims.exists(creatureAnimationKey("banguela", LPC_SPELLCAST_ATTACK.key, "down"))).toBe(false)
        const chosen = new Set(Array.from({ length: 40 }, () => creature.getAttackingAnimation()))
        expect([...chosen].every((action) => action === "attacking1" || action === "attacking2")).toBe(true)

        for (const action of ["attacking1", "attacking2"] as const) {
            expect(creature.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            const { hits, plays, frameCount } = attackOnce(creature, action, scene)
            expect(hits).toEqual([1])
            expect(plays[0].frameRate).toBe(frameCount * creature.getAttackingSpeed())
        }
    })

    it("the landed attack hurls a fireball from Banguela at the target, with either visual", async () => {
        const { Fireball } = await import("../../src/game/objects/Projectile/Fireball")
        for (const legacy of [new Set<string>(), new Set(["banguela"])]) {
            CreatureVisualRegistry.register("banguela", migratedCreatureVisual("banguela", legacy))
            const { scene } = createCreatureScene()
            const creature = build("banguela", scene)
            const target = build("zombie", scene)
            Object.assign(creature, { x: 120, y: 80, target })
            const fired: { owner: unknown; from: { x: number; y: number }; target: unknown }[] = []
            const fire = vi.spyOn(Fireball.prototype, "fire").mockImplementation(function (this: InstanceType<typeof Fireball>, to: Creature) {
                fired.push({ owner: this.owner, from: { x: this.x, y: this.y }, target: to })
            })

            creature.landAttack()

            expect(fired).toEqual([{ owner: creature, from: { x: 120, y: 80 }, target }])
            fire.mockRestore()
        }
    })

    it("with the legacy sheet he plays his spellcast attack and shooting channel again, under the same keys", () => {
        CreatureVisualRegistry.register("banguela", migratedCreatureVisual("banguela", new Set(["banguela"])))
        expect(CreatureVisualRegistry.get("banguela")).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        const { scene, anims } = createCreatureScene()
        const creature = build("banguela", scene)

        for (const direction of directions) {
            expect(anims.get(creatureAnimationKey("banguela", LPC_SPELLCAST_ATTACK.key, direction)).frames).toHaveLength(LPC_SPELLCAST_ATTACK.usedFramesPerRow)
            expect(anims.get(creatureAnimationKey("banguela", LPC_SHOOT_CAST.key, direction)).frames).toHaveLength(LPC_SHOOT_CAST.usedFramesPerRow)
            expect(anims.exists(creatureAnimationKey("banguela", "attacking1", direction))).toBe(false)
        }
        expect(creature.getAttackingAnimation()).toBe(LPC_SPELLCAST_ATTACK.key)
        expect(creature.getAttackAnimationImpactFrame(LPC_SPELLCAST_ATTACK.key)).toBe(LPC_SPELLCAST_ATTACK.impactFrame)
        expect(attackOnce(creature, LPC_SPELLCAST_ATTACK.key, scene).hits).toEqual([1])
    })

    it("a saved Banguela comes back identical with either visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("banguela", scene, "banguela-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("banguela", migratedCreatureVisual("banguela", new Set(["banguela"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("banguela", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
