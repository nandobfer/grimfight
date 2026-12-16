import { afterEach, describe, expect, it, vi } from "vitest"

// GRI-38: the skeleton plays its rig atlas in combat, summoned by Zairon (tinted) and by the
// Skeleton Necromancer, during its Slam and as a boss, while the rest of its family keeps the LPC
// sheets. Real creatures on the Phaser runtime stub, in the combat arena.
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
import { Archer } from "../../src/game/creature/classes/Archer"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { SkeletonNecromancer } from "../../src/game/creature/monsters/SkeletonNecromancer"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
/** The skeleton family: every name the summoners can pick, besides the skeleton itself. */
const variants = [...new Set(Skeleton.weightedList)].filter((name) => name !== "skeleton")

function animsOf(scene: Game) {
    return scene.anims as unknown as FakeAnimationManager
}

/** Every skeleton animation is built from the skeleton atlas texture only. */
function expectSkeletonAtlasAnimations(anims: FakeAnimationManager) {
    for (const action of actions) {
        for (const direction of directions) {
            const animation = anims.get(creatureAnimationKey("skeleton", action, direction))
            expect(animation, `${action} ${direction}`).toBeDefined()
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["skeleton"]))
        }
    }
}

afterEach(() => vi.restoreAllMocks())

describe("the skeleton plays its rig atlas (GRI-38)", () => {
    it("is registered with its monster atlas under its own texture key and a full-size initial frame", () => {
        const visual = CreatureVisualRegistry.get("skeleton")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("skeleton")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)
    })

    it("the rest of the family keeps its own LPC sheet: its own texture, never the skeleton atlas", () => {
        expect(variants.length).toBeGreaterThan(0)
        const { scene, anims } = createCreatureScene()
        MonsterRegistry.create("skeleton", scene)
        for (const name of variants) {
            const visual = CreatureVisualRegistry.get(name)
            expect(visual, name).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
            expect(visual, name).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
            expect(visual?.textureKey).toBe(name)

            MonsterRegistry.create(name, scene)
            const walk = anims.get(creatureAnimationKey(name, "walking", "down"))
            expect(walk, name).toBeDefined()
            expect(new Set(walk.frames.map((frame) => frame.textureKey))).toEqual(new Set([name]))
        }
        expectSkeletonAtlasAnimations(anims)
    })

    it("Zairon's tinted summons play the atlas and add no texture or animation", () => {
        const arena = createCombatArena()
        arena.addEnemy(MonsterRegistry.create("armored_skeleton", arena.scene), 2000, 2000)
        const zairon = arena.addPlayer(new Necromancer(arena.scene, "zairon-summoner"), 0, 0)
        vi.spyOn(RNG, "weightedPick").mockReturnValue("skeleton")
        const tints: number[] = []
        const summon = Summon.summon.bind(Summon)
        const summoned: Creature[] = []
        vi.spyOn(Summon, "summon").mockImplementation((...args: Parameters<typeof Summon.summon>) => {
            const minion = summon(...args)
            const setTint = minion.setTint.bind(minion)
            Object.assign(minion, { setTint: (tint: number) => (tints.push(tint), setTint(tint)) })
            summoned.push(minion)
            return minion
        })

        zairon.castAbility()
        const anims = animsOf(arena.scene)
        const created = anims.createCalls
        zairon.castAbility()
        zairon.castAbility()

        expect(summoned.map((minion) => minion.name)).toEqual(["skeleton", "skeleton", "skeleton"])
        expect(tints).toHaveLength(summoned.length)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("skeleton")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expectSkeletonAtlasAnimations(anims)
        for (const minion of summoned) expect(arena.playerTeam.minions.contains(minion)).toBe(true)
    })

    it("the Skeleton Necromancer's summons play the atlas and add no texture or animation", () => {
        const arena = createCombatArena()
        const target = arena.addPlayer(new Archer(arena.scene, "necro-target"), 0, 0)
        const necromancer = arena.addEnemy(new SkeletonNecromancer(arena.scene), 300, 0)
        necromancer.target = target
        vi.spyOn(RNG, "weightedPick").mockReturnValue("skeleton")
        const summoned: Creature[] = []
        const summon = Summon.summon.bind(Summon)
        vi.spyOn(Summon, "summon").mockImplementation((...args: Parameters<typeof Summon.summon>) => {
            const minion = summon(...args)
            summoned.push(minion)
            return minion
        })

        necromancer.castAbility()
        const anims = animsOf(arena.scene)
        const created = anims.createCalls
        necromancer.castAbility()

        expect(summoned.map((minion) => minion.name)).toEqual(["skeleton", "skeleton"])
        expect(anims.createCalls).toBe(created)
        expectSkeletonAtlasAnimations(anims)
        // The summoner keeps its own LPC sheet next to its atlas summons.
        expect(anims.exists(creatureAnimationKey("skeleton_necromancer", "attacking", "down"))).toBe(true)
    })

    it("the Slam grows the skeleton with a scale tween, without new animations or another texture", () => {
        const arena = createCombatArena()
        const target = arena.addPlayer(new Archer(arena.scene, "slam-target"), 0, 0)
        const skeleton = arena.addEnemy(new Skeleton(arena.scene), 40, 0)
        skeleton.target = target
        const anims = animsOf(arena.scene)
        const created = anims.createCalls
        const lastPlay = arena.lastPlay(skeleton)
        const tweens = arena.tweens.length

        skeleton.castAbility()

        const slam = arena.tweens.slice(tweens).find((tween) => tween.config.targets === skeleton && "scale" in tween.config)
        expect(slam).toBeDefined()
        expect(anims.createCalls).toBe(created)
        expect(arena.lastPlay(skeleton)).toBe(lastPlay)
        expect(skeleton.casting).toBe(false)
        expectSkeletonAtlasAnimations(anims)
    })

    it("a boss skeleton grows without creating its own animations or texture", () => {
        const { scene, anims } = createCreatureScene()
        const regular = MonsterRegistry.create("skeleton", scene) as Monster
        const created = anims.createCalls
        const boss = MonsterRegistry.create("skeleton", scene) as Monster
        boss.makeBoss(regular.challengeRating * 4)

        expect(boss.baseScale).toBeGreaterThan(regular.baseScale)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("skeleton")?.textureKey).toBe("skeleton")
    })
})

describe("returning the skeleton to its legacy visual (GRI-38)", () => {
    const registered = CreatureVisualRegistry.get("skeleton")!
    afterEach(() => CreatureVisualRegistry.register("skeleton", registered))

    it("picks the LPC sheet only for the skeleton; the other migrated creatures keep their atlas", () => {
        const legacy = new Set(["skeleton"])
        const skeleton = migratedCreatureVisual("skeleton", legacy)
        expect(skeleton).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(skeleton).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(skeleton.textureKey).toBe("skeleton")
        for (const name of ["dranho", "iago", "zombie"]) expect(migratedCreatureVisual(name, legacy)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    })

    it("a legacy skeleton plays the LPC rows again (no casting row) under the same keys", () => {
        CreatureVisualRegistry.register("skeleton", migratedCreatureVisual("skeleton", new Set(["skeleton"])))
        const { scene, anims } = createCreatureScene()
        MonsterRegistry.create("skeleton", scene)

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("skeleton", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("skeleton", "casting", "down"))).toBe(false)
    })
})
