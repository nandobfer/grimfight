import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-73: Jacrost on his rig atlas and back on his legacy SVG sheet, built for real on the Phaser runtime stub.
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
import { Jacrost } from "../../src/game/creature/classes/Jacrost"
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
import { JACROST_POSES, JACROST_SKIN } from "../../assets-src/creatures/jacrost/jacrost.skin"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const registered = CreatureVisualRegistry.get("jacrost")!

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function jacrostAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(rigAtlasMigration("jacrost")!).atlasPath), "utf8")) as JsonAtlasData
}

function buildJacrost(scene: Game, id = `jacrost-${Math.random()}`): Jacrost {
    return CharacterRegistry.create("jacrost", scene, id) as Jacrost
}

function svgRow(key: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    return SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === key)!
}

afterEach(() => {
    CreatureVisualRegistry.register("jacrost", registered)
    vi.restoreAllMocks()
})

describe("Jacrost on the rig atlas (GRI-73)", () => {
    it("is registered with the atlas written next to his legacy SVG sheet, which stays for the reversal", () => {
        expect(rigAtlasMigration("jacrost")).toEqual({ name: "jacrost", kind: "character", legacy: "svg" })
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(registered.textureKey).toBe("jacrost")
        const paths = rigAtlasPaths(rigAtlasMigration("jacrost")!)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/jacrost.png",
            atlasPath: "spritesheets/characters/jacrost.json",
            legacyPath: "spritesheets/characters/jacrost.svg",
        })
        for (const path of Object.values(paths)) expect(existsSync(publicFile(path)), path).toBe(true)
    })

    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = jacrostAtlas()
        const meta = atlas.meta as { creature?: string; legacy?: { path?: string; layout?: string } }
        expect(meta.creature).toBe("jacrost")
        expect(meta.legacy).toMatchObject({ path: "spritesheets/characters/jacrost.svg", layout: "svg" })
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has the legacy frame count and impact frame, each loop its length within one tick", () => {
        const atlas = jacrostAtlas()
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
        const jacrost = buildJacrost(scene)
        const atlas = jacrostAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("jacrost", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(jacrost.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildJacrost(scene, "jacrost-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildJacrost(scene, `jacrost-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("jacrost")?.textureKey).toBe("jacrost")
    })

    it("alternates his two strikes per unit without drawing from the gameplay RNG that rolls the loot", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
        const draws = Object.keys(rnd)
            .filter((key) => typeof rnd[key] === "function")
            .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
        const { scene } = createCreatureScene()
        const jacrost = buildJacrost(scene)
        const other = buildJacrost(scene)
        for (const draw of draws) draw.mockClear()

        const played = Array.from({ length: 6 }, () => jacrost.getAttackingAnimation())
        expect(new Set(played)).toEqual(new Set(attacks))
        for (const [index, animation] of played.entries()) expect(animation).toBe(attackVariantAt(index))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("lands each attack once, on the impact frame of the strike the attack path chose", () => {
        const { scene } = createCreatureScene({ state: "fighting" })
        const jacrost = buildJacrost(scene)
        const target = buildJacrost(scene)
        jacrost.refreshStats()
        target.refreshStats()
        jacrost.setPosition(100, 90)
        target.setPosition(160, 90)
        jacrost.target = target
        Object.assign(jacrost, { anims: { get: () => null }, play: () => jacrost })

        let played = { key: "", impact: 0 }
        const onAnimationFrame = jacrost.onAnimationFrame.bind(jacrost)
        vi.spyOn(jacrost, "onAnimationFrame").mockImplementation((key, impact, ...rest) => {
            played = { key, impact }
            onAnimationFrame(key, impact, ...rest)
        })
        let frame = 0
        const landedOn: number[] = []
        vi.spyOn(jacrost, "landAttack").mockImplementation(() => void landedOn.push(frame))

        for (let attack = 0; attack < 4; attack++) {
            landedOn.length = 0
            jacrost.startAttack()
            const action = attackVariantAt(attack)
            expect(played.key).toContain(action)
            expect(played.impact).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            for (frame = 1; frame <= svgRow(action).usedFramesPerRow; frame++) jacrost.emit("animationupdate", { key: played.key }, { index: frame })
            jacrost.emit("animationcomplete")
            expect(landedOn, `attack ${attack}`).toEqual([played.impact])
        }
    })

    it("shows the rig portrait while he plays his atlas, and the legacy portrait with the legacy visual", () => {
        expect(characterPortraitPath("jacrost", new Set())).toBe("portraits/jacrost-rig.webp")
        expect(characterPortraitPath("jacrost", new Set(["jacrost"]))).toBe("portraits/jacrost.webp")
        expect(existsSync(publicFile("portraits/jacrost-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/jacrost.webp"))).toBe(true)
    })
})

describe("Jacrost's rig skin", () => {
    it("draws the same kit (tunic with gold belt, open sleeves, spiky hair, shoes) in every view", () => {
        for (const view of ["front", "back", "side"] as const) {
            const prefix = view[0]
            const drawn = new Set(JACROST_SKIN.drawOrder[view])
            for (const part of ["torso", "skirt", "upperarm-l", "forearm-l", "upperarm-r", "forearm-r", "boot-l", "boot-r", "head", "hair"]) {
                expect(drawn.has(`${prefix}-${part}`), `${view} ${part}`).toBe(true)
            }
        }
    })

    it("throws the frost beam toward the target on the impact of his first strike only, in every view", () => {
        const clip = JACROST_SKIN.clips.find((entry) => entry.action === "attacking1")!
        for (const view of ["front", "back", "side"] as const) {
            const beam = JACROST_SKIN.parts.find((part) => part.view === view && part.effect === "beam")
            expect(beam, view).toBeDefined()
            expect(JACROST_SKIN.drawOrder[view]).toContain(beam!.id)
        }
        // Holds expanded into ticks, as the game plays them: the beam is on the impact tick only.
        const ticks = clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
        expect(ticks).toHaveLength(svgRow("attacking1").usedFramesPerRow)
        const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES.attacking1 - 1
        for (const [tick, pose] of ticks.entries()) {
            const beam = JACROST_POSES[pose].effects?.beam ?? 0
            if (tick === impactTick) expect(beam, `tick ${tick + 1} (${pose})`).toBeGreaterThan(0)
            else expect(beam, `tick ${tick + 1} (${pose})`).toBe(0)
        }
        // The committed atlas plays another frame right after the impact one, in every direction.
        const atlas = jacrostAtlas()
        for (const direction of directions) {
            const frames = atlas.animations![`attacking1_${direction}`]
            expect(frames[impactTick + 1], direction).not.toBe(frames[impactTick])
        }
    })

    it("exports his portrait from the first idle pose in the front view", () => {
        const firstIdle = JACROST_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(JACROST_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })
})

describe("Jacrost back on his legacy SVG sheet (debug menu)", () => {
    it("plays the SVG rows with their impact frames, under the same keys", () => {
        const legacy = migratedCreatureVisual("jacrost", new Set(["jacrost"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("jacrost")
        CreatureVisualRegistry.register("jacrost", legacy)

        const { scene, anims } = createCreatureScene()
        const jacrost = buildJacrost(scene)
        for (const action of attacks) expect(jacrost.getAttackAnimationImpactFrame(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const action of [...loops, ...attacks]) {
            const row = svgRow(action)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("jacrost", action, direction)).frames
                const start = row.startingFrame + column * SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
            }
        }
    })

    it("a saved Jacrost comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildJacrost(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("jacrost", migratedCreatureVisual("jacrost", new Set(["jacrost"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("jacrost", reloaded, dto.id) as Jacrost
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})
