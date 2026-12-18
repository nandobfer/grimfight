import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-75: Robilton on his rig atlas and back on his legacy SVG sheet, built for real on the Phaser runtime stub.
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
import { Robilton } from "../../src/game/creature/classes/Robilton"
import { calculateRobiltonCastDuration, robiltonCastingFrameRate } from "../../src/game/creature/classes/RobiltonNeutronStar"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasClipFrameRate, getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_IMPACT_FRAMES,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    impactFraction,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { ROBILTON_KIT, ROBILTON_POSES, ROBILTON_SKIN, robiltonShotTip } from "../../assets-src/creatures/robilton/robilton.skin"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("robilton")!

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function robiltonAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(rigAtlasMigration("robilton")!).atlasPath), "utf8")) as JsonAtlasData
}

function buildRobilton(scene: Game, id = `robilton-${Math.random()}`): Robilton {
    return CharacterRegistry.create("robilton", scene, id) as Robilton
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

/** Ticks of a clip, holds expanded, as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = ROBILTON_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

/** Casts the Neutron Star through the real ability path and returns the play config and the channel tween. */
function castNeutronStar(castingFrames?: number) {
    const arena = createCombatArena()
    const counters: Record<string, unknown>[] = []
    Object.assign(arena.scene.tweens, {
        addCounter: (config: Record<string, unknown>) => {
            counters.push(config)
            return { stop: () => undefined }
        },
    })
    const robilton = arena.addPlayer(buildRobilton(arena.scene, "robilton-caster"), 100, 100)
    const enemy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 180, 100)
    robilton.target = enemy
    const play = vi.spyOn(robilton, "play").mockReturnValue(robilton)
    const anims = arena.scene.anims as unknown as FakeAnimationManager
    if (castingFrames !== undefined) {
        // A visual whose casting clip has another frame count than the legacy row.
        const get = anims.get.bind(anims)
        vi.spyOn(anims, "get").mockImplementation((key: string) =>
            key.includes("-casting-") ? ({ ...get(key), frames: Array.from({ length: castingFrames }, (_, index) => ({ index })) } as ReturnType<typeof get>) : get(key)
        )
    }
    robilton.castAbility()
    return { robilton, play, counters, anims }
}

afterEach(() => {
    CreatureVisualRegistry.register("robilton", registered)
    vi.restoreAllMocks()
})

describe("Robilton on the rig atlas (GRI-75)", () => {
    it("is registered with the atlas written next to his legacy SVG sheet, which stays for the reversal", () => {
        expect(rigAtlasMigration("robilton")).toEqual({ name: "robilton", kind: "character", legacy: "svg" })
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(registered.textureKey).toBe("robilton")
        const paths = rigAtlasPaths(rigAtlasMigration("robilton")!)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/robilton.png",
            atlasPath: "spritesheets/characters/robilton.json",
            legacyPath: "spritesheets/characters/robilton.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = robiltonAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("robilton")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/robilton.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has the legacy frame count and impact frame, each loop its length within one tick", () => {
        const atlas = robiltonAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of attacks) {
            const frames = atlas.animations![`${action}_down`]
            expect(frames, action).toHaveLength(svgRow(action).usedFramesPerRow)
            expect(impacts.get(action), action).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            expect(impactFraction(impacts.get(action)!, frames.length)).toBeCloseTo(svgSpritesheetImpactFraction(action))
        }
        for (const action of loops) {
            const frames = atlas.animations![`${action}_down`]
            const rate = getJsonAtlasClipFrameRate(atlas, `${action}_down`, 0)
            expect(Math.abs(frames.length / rate - svgSpritesheetCycleSeconds(action)), action).toBeLessThanOrEqual(1 / rate + 1e-9)
        }
        // The channel loop keeps exactly the frame count of the legacy casting row.
        for (const direction of directions) expect(atlas.animations![`casting_${direction}`], direction).toHaveLength(svgRow("casting").usedFramesPerRow)
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const robilton = buildRobilton(scene)
        const atlas = robiltonAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("robilton", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(robilton.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildRobilton(scene, "robilton-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildRobilton(scene, `robilton-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("robilton")?.textureKey).toBe("robilton")
    })

    it("alternates his two shots per unit without drawing from the gameplay RNG that rolls the loot", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
        const draws = Object.keys(rnd)
            .filter((key) => typeof rnd[key] === "function")
            .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
        const { scene } = createCreatureScene()
        const robilton = buildRobilton(scene)
        const other = buildRobilton(scene)
        for (const draw of draws) draw.mockClear()

        const played = Array.from({ length: 6 }, () => robilton.getAttackingAnimation())
        expect(new Set(played)).toEqual(new Set(attacks))
        for (const [index, animation] of played.entries()) expect(animation).toBe(attackVariantAt(index))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("lands each attack once, on the impact frame of the shot the attack path chose", () => {
        const { scene } = createCreatureScene({ state: "fighting" })
        const robilton = buildRobilton(scene)
        const target = buildRobilton(scene)
        robilton.refreshStats()
        target.refreshStats()
        robilton.setPosition(100, 90)
        target.setPosition(160, 90)
        robilton.target = target
        Object.assign(robilton, { anims: { get: () => null }, play: () => robilton })

        let played = { key: "", impact: 0 }
        const onAnimationFrame = robilton.onAnimationFrame.bind(robilton)
        vi.spyOn(robilton, "onAnimationFrame").mockImplementation((key, impact, ...rest) => {
            played = { key, impact }
            onAnimationFrame(key, impact, ...rest)
        })
        let frame = 0
        const landedOn: number[] = []
        vi.spyOn(robilton, "landAttack").mockImplementation(() => void landedOn.push(frame))

        for (let attack = 0; attack < 4; attack++) {
            landedOn.length = 0
            robilton.startAttack()
            const action = attackVariantAt(attack)
            expect(played.key).toContain(action)
            expect(played.impact).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            for (frame = 1; frame <= svgRow(action).usedFramesPerRow; frame++) robilton.emit("animationupdate", { key: played.key }, { index: frame })
            robilton.emit("animationcomplete")
            expect(landedOn, `attack ${attack}`).toEqual([played.impact])
        }
    })

    it("the Neutron Star plays his casting clip by name, one loop over the whole channel", () => {
        const { robilton, play, counters, anims } = castNeutronStar()
        const key = creatureAnimationKey("robilton", "casting", robilton.facing)
        const duration = calculateRobiltonCastDuration(robilton.getAttackingSpeed())
        const frames = anims.get(key).frames.length
        expect(play).toHaveBeenCalledWith(expect.objectContaining({ key, repeat: -1, frameRate: robiltonCastingFrameRate(frames, duration) }), true)
        // The channel tween lasts the cast duration, and one loop of the clip lasts the same.
        expect(counters[0]).toMatchObject({ duration })
        const config = play.mock.calls[0][0] as Phaser.Types.Animations.PlayAnimationConfig
        expect((frames / config.frameRate!) * 1000).toBeCloseTo(duration)
        expect(robilton.casting).toBe(true)
    })

    it("shows the rig portrait while he plays his atlas, and the legacy portrait with the legacy visual", () => {
        expect(characterPortraitPath("robilton", new Set())).toBe("portraits/robilton-rig.webp")
        expect(characterPortraitPath("robilton", new Set(["robilton"]))).toBe("portraits/robilton.webp")
        expect(existsSync(publicFile("portraits/robilton-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/robilton.webp"))).toBe(true)
    })
})

describe("Robilton's channel rate", () => {
    it("makes one loop of any frame count last the cast duration", () => {
        for (const speed of [0.5, 1, 2]) {
            const duration = calculateRobiltonCastDuration(speed)
            for (const frames of [svgRow("casting").usedFramesPerRow, 4, 12]) {
                expect((frames / robiltonCastingFrameRate(frames, duration)) * 1000).toBeCloseTo(duration)
            }
        }
    })

    it("follows the frame count of the clip that actually plays, not the legacy row's", () => {
        for (const frames of [4, 12]) {
            const { robilton, play } = castNeutronStar(frames)
            const config = play.mock.calls[0][0] as Phaser.Types.Animations.PlayAnimationConfig
            expect((frames / config.frameRate!) * 1000, `${frames} frames`).toBeCloseTo(calculateRobiltonCastDuration(robilton.getAttackingSpeed()))
            vi.restoreAllMocks()
        }
    })

    it("stays finite and positive with degenerate input", () => {
        for (const [frames, duration] of [
            [0, 0],
            [Number.NaN, 500],
            [7, Number.NaN],
            [-3, -10],
        ]) {
            const rate = robiltonCastingFrameRate(frames, duration)
            expect(Number.isFinite(rate)).toBe(true)
            expect(rate).toBeGreaterThan(0)
        }
    })
})

describe("Robilton's rig skin", () => {
    it("draws the same kit (coat, head, hair and bow) in every view", () => {
        for (const view of views) {
            const prefix = view[0]
            const drawn = new Set(ROBILTON_SKIN.drawOrder[view])
            for (const part of [...ROBILTON_KIT, "upperarm-l", "forearm-l", "upperarm-r", "forearm-r", "boot-l", "boot-r"]) {
                expect(drawn.has(`${prefix}-${part}`), `${view} ${part}`).toBe(true)
            }
        }
    })

    it("never hides a kit part in any frame: the kit is body art, not bound to an effect", () => {
        for (const view of views) {
            for (const slot of ROBILTON_KIT) {
                const part = ROBILTON_SKIN.parts.find((entry) => entry.view === view && entry.id === `${view[0]}-${slot}`)
                expect(part, `${view} ${slot}`).toBeDefined()
                expect(part!.layer, `${view} ${slot}`).toBe("body")
                expect(part!.effect, `${view} ${slot}`).toBeUndefined()
            }
        }
        for (const clip of ROBILTON_SKIN.clips) for (const frame of clip.frames) expect(ROBILTON_POSES[frame.pose], `${clip.action} ${frame.pose}`).toBeDefined()
    })

    it("releases the shot on the impact tick of each attack, after at least two ticks of draw", () => {
        for (const action of attacks) {
            const ticks = clipTicks(action)
            const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES[action] - 1
            expect(ticks, action).toHaveLength(svgRow(action).usedFramesPerRow)
            expect(ROBILTON_POSES[ticks[impactTick]].effects?.shot, `${action} impact`).toBeGreaterThan(0)
            for (const tick of ticks.slice(0, impactTick)) expect(ROBILTON_POSES[tick].effects?.shot ?? 0, `${action} ${tick}`).toBe(0)
            // Anticipation: the arrow is nocked in at least the two ticks before the impact.
            for (const tick of ticks.slice(impactTick - 2, impactTick)) {
                const effects = ROBILTON_POSES[tick].effects ?? {}
                expect((effects.arrowRest ?? 0) + (effects.arrowHalf ?? 0) + (effects.arrowFull ?? 0), `${action} ${tick}`).toBeGreaterThan(0)
            }
        }
    })

    it("grows the charge small, medium, large and back in the channel loop, as the legacy casting row", () => {
        const sizes = clipTicks("casting").map((pose) => {
            const effects = ROBILTON_POSES[pose].effects ?? {}
            return effects.chargeLarge ? 3 : effects.chargeMedium ? 2 : effects.chargeSmall ? 1 : 0
        })
        expect(sizes).toEqual([0, 1, 2, 3, 3, 2, 1])
    })

    it("the flying arrow of each impact stays inside the frame, above the feet line", () => {
        const feet = (robiltonAtlas().meta as { feet: { y: number } }).feet.y
        for (const action of attacks) {
            for (const direction of directions) {
                const tip = robiltonShotTip(action, direction)
                expect(tip.x, `${action} ${direction}`).toBeGreaterThan(0)
                expect(tip.x, `${action} ${direction}`).toBeLessThan(64)
                expect(tip.y, `${action} ${direction}`).toBeLessThan(feet)
            }
        }
    })

    it("exports his portrait from the first idle pose in the front view", () => {
        const firstIdle = ROBILTON_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(ROBILTON_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })
})

describe("Robilton back on his legacy SVG sheet (debug menu)", () => {
    it("plays the SVG rows with their impact frames, under the same keys", () => {
        const legacy = migratedCreatureVisual("robilton", new Set(["robilton"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("robilton")
        CreatureVisualRegistry.register("robilton", legacy)

        const { scene, anims } = createCreatureScene()
        const robilton = buildRobilton(scene)
        for (const action of attacks) expect(robilton.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const action of [...loops, ...attacks]) {
            const row = svgRow(action)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("robilton", action, direction)).frames
                const start = row.startingFrame + column * SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
            }
        }
    })

    it("the channel loop lasts the same with the SVG casting row", () => {
        CreatureVisualRegistry.register("robilton", migratedCreatureVisual("robilton", new Set(["robilton"])))
        const { robilton, play, anims } = castNeutronStar()
        const key = creatureAnimationKey("robilton", "casting", robilton.facing)
        const frames = anims.get(key).frames.length
        expect(frames).toBe(svgRow("casting").usedFramesPerRow)
        const config = play.mock.calls[0][0] as Phaser.Types.Animations.PlayAnimationConfig
        expect((frames / config.frameRate!) * 1000).toBeCloseTo(calculateRobiltonCastDuration(robilton.getAttackingSpeed()))
    })

    it("a saved Robilton comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildRobilton(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("robilton", migratedCreatureVisual("robilton", new Set(["robilton"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("robilton", reloaded, dto.id) as Robilton
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})
