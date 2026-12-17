import { afterEach, describe, expect, it, vi } from "vitest"

// GRI-64: Ymir, the first character migrated from an LPC sheet, plays his rig atlas
// (`characters/ymir-rig.*`) in combat: repeated units share one definition per animation, the
// Freezing Nova adds no animation and still freezes from his position, and the debug menu reversal
// brings back the LPC rows. Real creatures on the Phaser runtime stub.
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
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Ymir } from "../../src/game/creature/classes/Ymir"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const

function expectYmirAtlasAnimations(anims: FakeAnimationManager) {
    for (const action of actions) {
        for (const direction of directions) {
            const animation = anims.get(creatureAnimationKey("ymir", action, direction))
            expect(animation, `${action} ${direction}`).toBeDefined()
            expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["ymir"]))
        }
    }
}

afterEach(() => vi.restoreAllMocks())

describe("Ymir plays his rig atlas (GRI-64)", () => {
    it("is registered with the character atlas next to his LPC sheet, under his own texture key", () => {
        const visual = CreatureVisualRegistry.get("ymir")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("ymir")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const loaded: string[] = []
        visual!.preload({ load: { atlas: (_key: string, texture: string, json: string) => loaded.push(texture, json), json: () => undefined } } as unknown as Phaser.Scene)
        const paths = rigAtlasPaths({ name: "ymir", kind: "character", legacy: "lpc" })
        expect(loaded.map((path) => path.split("?")[0])).toEqual([paths.texturePath, paths.atlasPath])
        // Never the LPC sheet, which stays for the reversal.
        expect(loaded.map((path) => path.split("?")[0])).not.toContain(paths.legacyPath)
    })

    it("repeated units share every animation definition, all built from the ymir texture", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("ymir", scene, "ymir-1")
        const created = anims.createCalls
        expectYmirAtlasAnimations(anims)

        for (let copy = 0; copy < 4; copy++) CharacterRegistry.create("ymir", scene, `ymir-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
    })

    it("the Freezing Nova expands from his position, freezes the enemies it reaches and adds no animation", () => {
        const arena = createCombatArena()
        const counters: Record<string, unknown>[] = []
        Object.assign(arena.scene.tweens, {
            addCounter: (config: Record<string, unknown>) => {
                counters.push(config)
                return { stop: () => undefined }
            },
        })
        const ymir = arena.addPlayer(new Ymir(arena.scene, "ymir-nova"), 100, 100)
        const near = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 130, 100)
        const far = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 2000, 2000)
        const anims = arena.scene.anims as unknown as FakeAnimationManager
        const ymirAnimations = () => [...anims.animations.keys()].filter((key) => key.startsWith("ymir")).sort()
        const before = ymirAnimations()
        expect(before.length).toBeGreaterThan(0)
        const play = vi.spyOn(ymir, "play").mockReturnValue(ymir)

        ymir.castAbility()
        // He plays the channel clip of his atlas while the wave expands.
        expect(play).toHaveBeenCalledWith(expect.objectContaining({ key: creatureAnimationKey("ymir", "casting", ymir.facing) }), true)
        expect(ymir.casting).toBe(true)
        expect(ymir.moveLocked).toBe(true)
        expect(counters).toHaveLength(1)

        const nova = counters[0] as { to: number; onUpdate: (tween: { getValue: () => number }) => void; onComplete: () => void }
        nova.onUpdate({ getValue: () => Phaser.Math.Distance.Between(ymir.x, ymir.y, near.x, near.y) })
        expect(near.frozen).toBe(true)
        expect(far.frozen).toBeFalsy()

        nova.onComplete()
        expect(ymir.casting).toBe(false)
        expect(ymir.moveLocked).toBe(false)
        // The nova and its FX never touch Ymir's own animations.
        expect(ymirAnimations()).toEqual(before)

        // A second cast reuses every definition (the FX ones included): nothing new is created.
        const created = anims.createCalls
        ymir.castAbility()
        const again = counters[1] as typeof nova
        again.onUpdate({ getValue: () => again.to })
        again.onComplete()
        expect(anims.createCalls).toBe(created)
        expect(ymirAnimations()).toEqual(before)
    })

    it("shows the rig portrait while he plays the atlas, and the legacy one with the legacy visual", () => {
        expect(characterPortraitPath("ymir", new Set())).toBe("portraits/ymir-rig.webp")
        expect(characterPortraitPath("ymir", new Set(["ymir"]))).toBe("portraits/ymir.webp")
    })
})

/**
 * The sprite's animation state, as Phaser keeps it: `play` replaces the animation (stopping the one
 * before with `animationstop`, like Phaser does) and frames advance through `animationupdate`.
 */
function observeAnimation(creature: Ymir) {
    const sprite = {
        key: "",
        frame: 0,
        playing: false,
        plays: [] as string[],
        advanceTo(index: number) {
            for (let next = sprite.frame + 1; next <= index; next++) {
                sprite.frame = next
                creature.emit("animationupdate", { key: sprite.key }, { index: next })
            }
        },
        complete() {
            sprite.playing = false
            creature.emit("animationcomplete", { key: sprite.key })
        },
    }
    Object.assign(creature, {
        play: (config: string | Phaser.Types.Animations.PlayAnimationConfig, ignoreIfPlaying = false) => {
            const play = typeof config === "string" ? { key: config } : config
            if (ignoreIfPlaying && sprite.playing && sprite.key === play.key) return creature
            if (sprite.playing) {
                sprite.playing = false
                creature.emit("animationstop", { key: sprite.key })
            }
            sprite.plays.push(play.key!)
            sprite.key = play.key!
            sprite.frame = (play.startFrame ?? 0) + 1
            sprite.playing = true
            return creature
        },
    })
    return sprite
}

describe("Freezing Nova started by mana during a basic attack (GRI-64)", () => {
    const registered = CreatureVisualRegistry.get("ymir")!
    afterEach(() => CreatureVisualRegistry.register("ymir", registered))

    it.each(["atlas", "legacy"] as const)("with the %s visual, the attack still lands once and the nova still freezes", (visual) => {
        if (visual === "legacy") CreatureVisualRegistry.register("ymir", migratedCreatureVisual("ymir", new Set(["ymir"])))
        const arena = createCombatArena()
        const counters: { onUpdate: (tween: { getValue: () => number }) => void; onComplete: () => void }[] = []
        Object.assign(arena.scene.tweens, {
            addCounter: (config: (typeof counters)[number]) => {
                counters.push(config)
                return { stop: () => undefined }
            },
        })
        const ymir = arena.addPlayer(new Ymir(arena.scene, `ymir-${visual}-mid-attack`), 100, 100)
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 130, 100)
        ymir.target = target
        const sprite = observeAnimation(ymir)
        const hits = vi.spyOn(target, "takeDamage")
        const health = target.health

        ymir.startAttack()
        const attackKey = sprite.key
        expect(attackKey).toMatch(/^ymir-attacking[12]-/)
        const impact = ymir.getAttackAnimationImpactFrame(attackKey.includes("attacking1") ? "attacking1" : "attacking2")
        sprite.advanceTo(impact - 1)

        // Mana regeneration fills the bar before the impact frame: the nova starts mid-attack.
        ymir.gainMana(ymir.maxMana)
        expect(ymir.casting).toBe(true)
        expect(counters).toHaveLength(1)
        // The attack keeps playing until its impact.
        expect(sprite.key).toBe(attackKey)

        sprite.advanceTo(impact)
        expect(hits).toHaveBeenCalledTimes(1)
        expect(target.health).toBeLessThan(health)
        sprite.complete()
        expect(hits).toHaveBeenCalledTimes(1)
        expect(ymir.attacking).toBe(false)
        // His next frame update decides the pending channel clip.
        ymir.update(0, 0)

        const casting = creatureAnimationKey("ymir", "casting", ymir.facing)
        // The atlas then shows the channel while the wave still expands; the LPC sheet has no casting row.
        if (visual === "atlas") expect(sprite.key).toBe(casting)
        else expect(sprite.plays.filter((key) => key.includes("-casting-"))).toEqual([])

        counters[0].onUpdate({ getValue: () => Phaser.Math.Distance.Between(ymir.x, ymir.y, target.x, target.y) })
        expect(target.frozen).toBe(true)
        counters[0].onComplete()
        expect(ymir.casting).toBe(false)
    })

    it("shows the channel clip when the punch kills its target and he turns to another one during the wave", () => {
        const arena = createCombatArena()
        const counters: { onComplete: () => void }[] = []
        Object.assign(arena.scene.tweens, {
            addCounter: (config: (typeof counters)[number]) => {
                counters.push(config)
                return { stop: () => undefined }
            },
        })
        const ymir = arena.addPlayer(new Ymir(arena.scene, "ymir-retarget"), 100, 100)
        const target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 130, 100)
        arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 400, 400)
        ymir.target = target
        const sprite = observeAnimation(ymir)
        const hits = vi.spyOn(target, "takeDamage")

        ymir.startAttack()
        const attackKey = sprite.key
        const impact = ymir.getAttackAnimationImpactFrame(attackKey.includes("attacking1") ? "attacking1" : "attacking2")
        sprite.advanceTo(impact - 1)
        ymir.gainMana(ymir.maxMana)
        sprite.advanceTo(impact)
        expect(hits).toHaveBeenCalledTimes(1)

        // The punch killed it: on his next frame he picks another target, whose idle replaces the
        // attack (stopping it, as Phaser does) inside the same update. The wave is still expanding.
        target.active = false
        ymir.update(0, 0)

        expect(ymir.attacking).toBe(false)
        expect(ymir.casting).toBe(true)
        expect(sprite.plays.some((key) => key.startsWith("ymir-idle-"))).toBe(true)
        // The swap is done before the clip is decided: the channel is what he shows, not the idle.
        expect(sprite.key).toBe(creatureAnimationKey("ymir", "casting", ymir.facing))
        expect(hits).toHaveBeenCalledTimes(1)
        counters[0].onComplete()
    })

    it("skips the channel clip when the wave is over before the attack ends", () => {
        const arena = createCombatArena()
        const counters: { onComplete: () => void }[] = []
        Object.assign(arena.scene.tweens, {
            addCounter: (config: (typeof counters)[number]) => {
                counters.push(config)
                return { stop: () => undefined }
            },
        })
        const ymir = arena.addPlayer(new Ymir(arena.scene, "ymir-short-nova"), 100, 100)
        ymir.target = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 130, 100)
        const sprite = observeAnimation(ymir)

        ymir.startAttack()
        const attackKey = sprite.key
        ymir.gainMana(ymir.maxMana)
        counters[0].onComplete()
        expect(ymir.casting).toBe(false)
        sprite.complete()
        ymir.update(0, 0)

        expect(sprite.plays.filter((key) => key.includes("-casting-"))).toEqual([])
        expect(sprite.key).toBe(attackKey)
    })
})

describe("returning Ymir to his LPC sheet (GRI-64)", () => {
    const registered = CreatureVisualRegistry.get("ymir")!
    afterEach(() => CreatureVisualRegistry.register("ymir", registered))

    it("plays the LPC character rows again (no casting row) under the same keys", () => {
        const legacy = migratedCreatureVisual("ymir", new Set(["ymir"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("ymir")

        CreatureVisualRegistry.register("ymir", legacy)
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("ymir", scene, "ymir-legacy")

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("ymir", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("ymir", "casting", "down"))).toBe(false)
        expect(anims.get(creatureAnimationKey("ymir", "walking", "down")).frames).toHaveLength(LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === "walking")!.usedFramesPerRow)
    })

    it("casts the Freezing Nova without a casting animation, as before the migration", () => {
        CreatureVisualRegistry.register("ymir", migratedCreatureVisual("ymir", new Set(["ymir"])))
        const arena = createCombatArena()
        Object.assign(arena.scene.tweens, { addCounter: () => ({ stop: () => undefined }) })
        const ymir = arena.addPlayer(new Ymir(arena.scene, "ymir-legacy-nova"), 100, 100)
        const play = vi.spyOn(ymir, "play").mockReturnValue(ymir)

        ymir.castAbility()
        expect(ymir.casting).toBe(true)
        expect(play.mock.calls.filter(([config]) => JSON.stringify(config).includes("-casting-"))).toEqual([])
    })
})
