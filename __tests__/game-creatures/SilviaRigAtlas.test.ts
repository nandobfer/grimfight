import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync } from "node:fs"
import { join } from "node:path"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return runtime
})

vi.mock("phaser", () =>
    new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key]),
            has: () => true,
        }
    )
)

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { Silvia } from "../../src/game/creature/classes/Silvia"
import { SILVIA_CASTING_FRAME_RATE, SILVIA_HAND_OFFSETS } from "../../src/game/creature/classes/SilviaChains"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

// GRI-76: Silvia in combat with her rig atlas and with silvia.svg (the debug menu's legacy visual).

const attacks = ["attacking1", "attacking2"] as const
const registered = CreatureVisualRegistry.get("silvia")!

afterEach(() => {
    CreatureVisualRegistry.register("silvia", registered)
    vi.restoreAllMocks()
})

function useVisual(legacy: boolean) {
    CreatureVisualRegistry.register("silvia", migratedCreatureVisual("silvia", new Set(legacy ? ["silvia"] : [])))
}

/** Every function of the gameplay RNG, spied: none may run for the visual choice. */
function spyGameplayRng() {
    const rnd = (phaser as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

type PlayConfig = string | { key: string; frameRate?: number; repeat?: number }

/** Records the full `play` configurations of a creature (the arena keeps only the keys). */
function recordPlays(creature: Silvia): Exclude<PlayConfig, string>[] {
    const configs: Exclude<PlayConfig, string>[] = []
    const play = creature.play.bind(creature)
    Object.assign(creature, {
        play: (config: PlayConfig, ignoreIfPlaying?: boolean) => {
            configs.push(typeof config === "string" ? { key: config } : config)
            return play(config as never, ignoreIfPlaying)
        },
    })
    return configs
}

describe("Silvia on the rig atlas (GRI-76)", () => {
    it("is registered with the atlas written next to silvia.svg, which stays for the reversal", () => {
        const visual = CreatureVisualRegistry.get("silvia")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("silvia")
        const paths = rigAtlasPaths(rigAtlasMigration("silvia")!)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/silvia.png",
            atlasPath: "spritesheets/characters/silvia.json",
            legacyPath: "spritesheets/characters/silvia.svg",
        })
        for (const path of [paths.texturePath, paths.atlasPath, paths.legacyPath, rigPortraitPath("silvia"), legacyPortraitPath("silvia")]) {
            expect(existsSync(join(process.cwd(), "public/assets", path)), path).toBe(true)
        }
    })

    it.each([false, true])("legacy %s: alternates the two strikes per unit without drawing from the gameplay RNG", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const silvia = arena.addPlayer(CharacterRegistry.create("silvia", arena.scene, "silvia-a")) as Silvia
        const other = arena.addPlayer(CharacterRegistry.create("silvia", arena.scene, "silvia-b")) as Silvia
        const draws = spyGameplayRng()

        const played = Array.from({ length: 6 }, () => silvia.getAttackingAnimation())
        played.forEach((animation, index) => expect(animation).toBe(attackVariantAt(index)))
        expect(new Set(played)).toEqual(new Set(attacks))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it.each([false, true])("legacy %s: each strike lands once, on the impact frame of its visual; repeated units add no animation", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        const silvia = arena.addPlayer(CharacterRegistry.create("silvia", scene, "silvia"), 0, 0) as Silvia
        const anims = scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("silvia", scene, "second-silvia"), 200, 0)
        expect(anims.createCalls).toBe(created)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 40, 0)
        silvia.target = target
        const impacts = legacy ? new Map(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES)) : getJsonAtlasImpactFrames(committedAtlasJson("silvia-atlas-data") as JsonAtlasData)
        let frame = 0
        const landed: number[] = []
        const landAttack = silvia.landAttack.bind(silvia)
        vi.spyOn(silvia, "landAttack").mockImplementation(() => {
            landed.push(frame)
            landAttack()
        })

        for (const [attack, action] of ["attacking1", "attacking2", "attacking1"].entries()) {
            landed.length = 0
            silvia.attacking = false
            silvia.startAttack()
            const key = arena.lastPlay(silvia)!
            expect(key, `attack ${attack}`).toBe(`silvia-${action}-${silvia.facing}`)
            const impact = impacts.get(action)!
            expect(impact).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action as keyof typeof SVG_SPRITESHEET_IMPACT_FRAMES])
            expect(silvia.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            expect(frames).toBe(SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!.usedFramesPerRow)
            for (frame = 1; frame <= frames; frame++) silvia.emit("animationupdate", { key }, { index: frame })
            silvia.emit("animationcomplete", { key })
            expect(landed, `attack ${attack} lands once on its impact`).toEqual([impact])
        }
    })

    it.each([false, true])("legacy %s: the chains loop the casting clip at the class rate, with as many frames as silvia.svg (same cadence)", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        const silvia = arena.addPlayer(CharacterRegistry.create("silvia", scene, "silvia"), 0, 0) as Silvia
        arena.addEnemy(MonsterRegistry.create("skeleton", scene), 120, 0)
        const configs = recordPlays(silvia)

        expect(silvia.castAbility()).not.toBe(false)

        const cast = configs.filter((config) => config.key.startsWith("silvia-casting-"))
        expect(cast).toHaveLength(1)
        expect(cast[0]).toMatchObject({ key: `silvia-casting-${silvia.facing}`, frameRate: SILVIA_CASTING_FRAME_RATE, repeat: -1 })
        const anims = scene.anims as unknown as FakeAnimationManager
        const castingRow = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === "casting")!
        expect(anims.get(cast[0].key).frames).toHaveLength(castingRow.usedFramesPerRow)
    })

    it.each([false, true])("legacy %s: both chains leave from the hand points of the class", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        const silvia = arena.addPlayer(CharacterRegistry.create("silvia", scene, "silvia"), 100, 100) as Silvia
        arena.addEnemy(MonsterRegistry.create("skeleton", scene), 220, 100)
        const zones: { x: number; y: number }[] = []
        // The chain hitboxes are the zones the scene creates: each one starts on its chain's origin.
        const add = scene.add
        Object.assign(scene, {
            add: new Proxy(add, {
                get: (target, key, receiver) =>
                    key === "zone"
                        ? (x: number, y: number, width?: number, height?: number) => {
                              zones.push({ x, y })
                              return target.zone(x, y, width, height)
                          }
                        : Reflect.get(target, key, receiver),
            }),
        })

        silvia.castAbility()

        const offsets = SILVIA_HAND_OFFSETS[silvia.facing]
        expect(zones).toEqual([
            { x: silvia.x + offsets[-1].x, y: silvia.y + offsets[-1].y },
            { x: silvia.x + offsets[1].x, y: silvia.y + offsets[1].y },
        ])
    })

    it("shows the rig portrait with the atlas and the old portrait with the legacy visual", () => {
        expect(characterPortraitPath("silvia", new Set())).toBe("portraits/silvia-rig.webp")
        expect(characterPortraitPath("silvia", new Set(["silvia"]))).toBe("portraits/silvia.webp")
    })
})

describe("Silvia back on silvia.svg (GRI-76)", () => {
    it("plays the legacy SVG rows under the same keys", () => {
        const legacy = migratedCreatureVisual("silvia", new Set(["silvia"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("silvia")
    })

    it("a saved Silvia comes back identical with either visual: saves never store the visual", () => {
        const arena = createCombatArena({ state: "idle" })
        const withAtlas = CharacterRegistry.create("silvia", arena.scene, "silvia-saved")
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        useVisual(true)
        const reloaded = createCombatArena({ state: "idle" })
        const withLegacy = CharacterRegistry.create("silvia", reloaded.scene, dto.id)
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})
