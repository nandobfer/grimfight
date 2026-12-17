import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-74: Melisandre on her rig atlas and back on her legacy SVG sheet, built for real on the Phaser runtime stub.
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

const fireballs = vi.hoisted(() => ({ fired: [] as { x: number; y: number; owner: unknown; target: unknown }[] }))

vi.mock("../../src/game/objects/Projectile/Fireball", () => ({
    Fireball: class {
        constructor(
            _scene: unknown,
            private readonly x: number,
            private readonly y: number,
            private readonly owner: unknown
        ) {}
        fire(target: unknown) {
            fireballs.fired.push({ x: this.x, y: this.y, owner: this.owner, target })
        }
    },
}))

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Melisandre } from "../../src/game/creature/classes/Melisandre"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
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
import { MELISANDRE_POSES, MELISANDRE_SKIN } from "../../assets-src/creatures/melisandre/melisandre.skin"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const views = ["front", "back", "side"] as const
const registered = CreatureVisualRegistry.get("melisandre")!

/** Body slots of her kit: black cloak, red dress and bodice (collar and ruby), sleeves, shoes, head and hair. */
const KIT = ["cloak", "skirt", "torso", "upperarm-l", "forearm-l", "hand-l", "upperarm-r", "forearm-r", "hand-r", "boot-l", "boot-r", "head", "hair"] as const

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function melisandreAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(rigAtlasMigration("melisandre")!).atlasPath), "utf8")) as JsonAtlasData
}

function buildMelisandre(scene: Game, id = `melisandre-${Math.random()}`): Melisandre {
    return CharacterRegistry.create("melisandre", scene, id) as Melisandre
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

/** Every pose a clip plays, one per tick (holds expanded), as the game plays them. */
function clipTicks(action: string): string[] {
    const clip = MELISANDRE_SKIN.clips.find((entry) => entry.action === action)!
    return clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

function gameplayDraws() {
    const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

afterEach(() => {
    CreatureVisualRegistry.register("melisandre", registered)
    fireballs.fired.length = 0
    vi.restoreAllMocks()
})

describe("Melisandre on the rig atlas (GRI-74)", () => {
    it("is registered with the atlas written next to her legacy SVG sheet, which stays for the reversal", () => {
        expect(rigAtlasMigration("melisandre")).toEqual({ name: "melisandre", kind: "character", legacy: "svg" })
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(registered.textureKey).toBe("melisandre")
        const paths = rigAtlasPaths(rigAtlasMigration("melisandre")!)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/melisandre.png",
            atlasPath: "spritesheets/characters/melisandre.json",
            legacyPath: "spritesheets/characters/melisandre.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names her creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = melisandreAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("melisandre")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/melisandre.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has the legacy frame count and impact frame, each loop its length within one tick", () => {
        const atlas = melisandreAtlas()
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
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const melisandre = buildMelisandre(scene)
        const atlas = melisandreAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("melisandre", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(melisandre.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildMelisandre(scene, "melisandre-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildMelisandre(scene, `melisandre-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("melisandre")?.textureKey).toBe("melisandre")
    })

    it("alternates her two attacks per unit without drawing from the gameplay RNG that rolls the loot", () => {
        const draws = gameplayDraws()
        const { scene } = createCreatureScene()
        const melisandre = buildMelisandre(scene)
        const other = buildMelisandre(scene)
        for (const draw of draws) draw.mockClear()

        const played = Array.from({ length: 6 }, () => melisandre.getAttackingAnimation())
        expect(new Set(played)).toEqual(new Set(attacks))
        for (const [index, animation] of played.entries()) expect(animation).toBe(attackVariantAt(index))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("plays the same attack sequence with either visual, so switching visuals shifts no gameplay roll", () => {
        const sequence = (legacy: boolean) => {
            if (legacy) CreatureVisualRegistry.register("melisandre", migratedCreatureVisual("melisandre", new Set(["melisandre"])))
            const draws = gameplayDraws()
            const { scene } = createCreatureScene()
            const melisandre = buildMelisandre(scene)
            for (const draw of draws) draw.mockClear()
            const played = Array.from({ length: 6 }, () => melisandre.getAttackingAnimation())
            const drawn = draws.reduce((total, draw) => total + draw.mock.calls.length, 0)
            vi.restoreAllMocks()
            return { played, drawn }
        }
        const atlas = sequence(false)
        const legacy = sequence(true)
        expect(legacy.played).toEqual(atlas.played)
        expect(atlas.drawn).toBe(0)
        expect(legacy.drawn).toBe(0)
    })

    it("lands each attack once, on the impact frame of the attack the attack path chose, with the fireball leaving from her", () => {
        const { scene } = createCreatureScene({ state: "fighting" })
        const melisandre = buildMelisandre(scene)
        const target = buildMelisandre(scene)
        melisandre.refreshStats()
        target.refreshStats()
        melisandre.setPosition(100, 90)
        target.setPosition(160, 90)
        melisandre.target = target
        Object.assign(melisandre, { anims: { get: () => null }, play: () => melisandre })

        let played = { key: "", impact: 0 }
        const onAnimationFrame = melisandre.onAnimationFrame.bind(melisandre)
        vi.spyOn(melisandre, "onAnimationFrame").mockImplementation((key, impact, ...rest) => {
            played = { key, impact }
            onAnimationFrame(key, impact, ...rest)
        })
        let frame = 0
        const landedOn: number[] = []
        const landAttack = melisandre.landAttack.bind(melisandre)
        vi.spyOn(melisandre, "landAttack").mockImplementation(() => {
            landedOn.push(frame)
            landAttack()
        })

        for (let attack = 0; attack < 4; attack++) {
            landedOn.length = 0
            fireballs.fired.length = 0
            melisandre.startAttack()
            const action = attackVariantAt(attack)
            expect(played.key).toContain(action)
            expect(played.impact).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            for (frame = 1; frame <= svgRow(action).usedFramesPerRow; frame++) melisandre.emit("animationupdate", { key: played.key }, { index: frame })
            melisandre.emit("animationcomplete")
            expect(landedOn, `attack ${attack}`).toEqual([played.impact])
            expect(fireballs.fired, `attack ${attack}`).toEqual([{ x: melisandre.x, y: melisandre.y, owner: melisandre, target }])
        }
    })

    it("shows the rig portrait while she plays her atlas, and the legacy portrait with the legacy visual", () => {
        expect(characterPortraitPath("melisandre", new Set())).toBe("portraits/melisandre-rig.webp")
        expect(characterPortraitPath("melisandre", new Set(["melisandre"]))).toBe("portraits/melisandre.webp")
        expect(existsSync(publicFile("portraits/melisandre-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/melisandre.webp"))).toBe(true)
    })
})

describe("Melisandre's rig skin", () => {
    it("draws the same kit (cloak, red dress with collar and ruby, sleeves, shoes, long hair) in every view", () => {
        for (const view of views) {
            const prefix = view[0]
            const drawn = new Set(MELISANDRE_SKIN.drawOrder[view])
            for (const slot of KIT) {
                const part = MELISANDRE_SKIN.parts.find((entry) => entry.id === `${prefix}-${slot}`)
                expect(part, `${view} ${slot}`).toBeDefined()
                // Kit slots are body parts with no effect: no pose can turn them off.
                expect(part!.layer, `${view} ${slot}`).toBe("body")
                expect(part!.effect, `${view} ${slot}`).toBeUndefined()
                expect(drawn.has(part!.id), `${view} ${slot}`).toBe(true)
            }
        }
    })

    it("every pose of every clip keeps the whole kit: no pose hides or scales away a slot", () => {
        for (const clip of MELISANDRE_SKIN.clips) {
            for (const pose of clipTicks(clip.action)) {
                const definition = MELISANDRE_POSES[pose]
                expect(definition, `${clip.action} ${pose}`).toBeDefined()
                for (const view of views) {
                    for (const slot of KIT) {
                        const bone = MELISANDRE_SKIN.parts.find((entry) => entry.id === `${view[0]}-${slot}`)!.bone
                        for (const change of [definition.bones?.[bone], definition.views?.[view]?.[bone]]) {
                            expect(change?.sx ?? 1, `${clip.action} ${pose} ${view} ${slot}`).not.toBe(0)
                            expect(change?.sy ?? 1, `${clip.action} ${pose} ${view} ${slot}`).not.toBe(0)
                        }
                    }
                }
            }
        }
    })

    it("throws the fireball streak toward the target on the impact of her first attack only, in every view", () => {
        for (const view of views) {
            const trail = MELISANDRE_SKIN.parts.find((part) => part.view === view && part.effect === "trail")
            expect(trail, view).toBeDefined()
            expect(MELISANDRE_SKIN.drawOrder[view]).toContain(trail!.id)
        }
        const ticks = clipTicks("attacking1")
        expect(ticks).toHaveLength(svgRow("attacking1").usedFramesPerRow)
        const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES.attacking1 - 1
        for (const [tick, pose] of ticks.entries()) {
            const trail = MELISANDRE_POSES[pose].effects?.trail ?? 0
            if (tick === impactTick) expect(trail, `tick ${tick + 1} (${pose})`).toBeGreaterThan(0)
            else expect(trail, `tick ${tick + 1} (${pose})`).toBe(0)
        }
        // At least two ticks of anticipation gather the fireball before it leaves.
        expect(impactTick).toBeGreaterThanOrEqual(2)
        const atlas = melisandreAtlas()
        for (const direction of directions) {
            const frames = atlas.animations![`attacking1_${direction}`]
            expect(frames[impactTick + 1], direction).not.toBe(frames[impactTick])
        }
    })

    it("flares the ruby and lights her palms on the impact of her second attack, after an anticipation", () => {
        for (const view of views) {
            for (const effect of ["ruby", "burst"]) {
                const part = MELISANDRE_SKIN.parts.find((entry) => entry.view === view && entry.effect === effect)
                expect(part, `${view} ${effect}`).toBeDefined()
                expect(MELISANDRE_SKIN.drawOrder[view]).toContain(part!.id)
            }
        }
        const ticks = clipTicks("attacking2")
        expect(ticks).toHaveLength(svgRow("attacking2").usedFramesPerRow)
        const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES.attacking2 - 1
        const impact = MELISANDRE_POSES[ticks[impactTick]].effects ?? {}
        expect(impact.ruby).toBeGreaterThan(0)
        expect(impact.burst).toBeGreaterThan(0)
        expect(new Set(ticks.slice(0, impactTick)).size).toBeGreaterThanOrEqual(2)
    })

    it("exports her portrait from the first idle pose in the front view", () => {
        const firstIdle = MELISANDRE_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(MELISANDRE_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })
})

describe("Melisandre back on her legacy SVG sheet (debug menu)", () => {
    it("plays the SVG rows with their impact frames, under the same keys", () => {
        const legacy = migratedCreatureVisual("melisandre", new Set(["melisandre"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("melisandre")
        CreatureVisualRegistry.register("melisandre", legacy)

        const { scene, anims } = createCreatureScene()
        const melisandre = buildMelisandre(scene)
        for (const action of attacks) expect(melisandre.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const action of [...loops, ...attacks]) {
            const row = svgRow(action)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("melisandre", action, direction)).frames
                const start = row.startingFrame + column * SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
            }
        }
    })

    it("a saved Melisandre comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildMelisandre(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("melisandre", migratedCreatureVisual("melisandre", new Set(["melisandre"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("melisandre", reloaded, dto.id) as Melisandre
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})
