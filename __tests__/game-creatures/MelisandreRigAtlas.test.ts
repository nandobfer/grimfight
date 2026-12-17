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
import { FLAME_PHASES, haloPhaseEffect, MELISANDRE_CLIPS, MELISANDRE_POSES, MELISANDRE_RIG, MELISANDRE_SKIN, palmPhaseEffect } from "../../assets-src/creatures/melisandre/melisandre.skin"
import { flamePhaseIndex } from "../../assets-src/creatures/rig/flamePhases"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid"
import type { ClipDef, Pose } from "../../scripts/creature-rig/types"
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
            const ruby = MELISANDRE_SKIN.parts.find((entry) => entry.view === view && entry.effect === "ruby")
            expect(ruby, `${view} ruby`).toBeDefined()
            expect(MELISANDRE_SKIN.drawOrder[view]).toContain(ruby!.id)
        }
        const ticks = clipTicks("attacking2")
        expect(ticks).toHaveLength(svgRow("attacking2").usedFramesPerRow)
        const impactTick = SVG_SPRITESHEET_IMPACT_FRAMES.attacking2 - 1
        const impact = MELISANDRE_POSES[ticks[impactTick]].effects ?? {}
        expect(impact.ruby).toBeGreaterThan(0)
        expect(FLAME_PHASES.some((phase) => (impact[palmPhaseEffect(phase)] ?? 0) > 0)).toBe(true)
        expect(new Set(ticks.slice(0, impactTick)).size).toBeGreaterThanOrEqual(2)
    })

    it("exports her portrait from the first idle pose in the front view", () => {
        const firstIdle = MELISANDRE_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(MELISANDRE_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })
})

/** Every tick of an action's clip (holds expanded), with the pose it plays. */
function ticksOf(clips: readonly ClipDef[], action: string): string[] {
    return clips.find((clip) => clip.action === action)!.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
}

/** The phases lit in a pose, for one flame group (palms or halo). */
function litPhases(pose: Pose, effect: (phase: (typeof FLAME_PHASES)[number]) => string): string[] {
    return FLAME_PHASES.filter((phase) => (pose.effects?.[effect(phase)] ?? 0) > 0)
}

/**
 * Problems of the flicker of a clip: on every tick with flames exactly one phase is lit per group, the
 * phase follows the tick through the shared `flamePhaseIndex`, two consecutive ticks with flames never
 * show the same phase, and neither do the last and the first tick, where a looping clip wraps.
 */
function flickerProblems(clips: readonly ClipDef[], poses: Record<string, Pose>, action: string): string[] {
    const problems: string[] = []
    const ticks = ticksOf(clips, action)
    const phases = ticks.map((name) => {
        const pose = poses[name]
        return [...new Set([...litPhases(pose, palmPhaseEffect), ...litPhases(pose, haloPhaseEffect)])]
    })
    for (const [tick, lit] of phases.entries()) {
        if (lit.length === 0) continue
        if (lit.length !== 1) problems.push(`${action} tick ${tick + 1}: phases ${lit}`)
        else if (lit[0] !== FLAME_PHASES[flamePhaseIndex(tick, ticks.length)]) problems.push(`${action} tick ${tick + 1}: phase ${lit[0]}`)
        const before = phases[tick - 1]
        if (before?.length && before[0] === lit[0]) problems.push(`${action} tick ${tick + 1}: same phase as the tick before`)
    }
    const [first, last] = [phases[0], phases.at(-1)]
    if (ticks.length > 1 && first?.length && last?.length && first[0] === last[0]) problems.push(`${action}: the last tick and the first share phase ${first[0]} across the loop`)
    return problems
}

describe("Melisandre's build and flames (GRI-74, plan v2)", () => {
    it("is slender but stands on the humanoid ground: same feet pivot, ground contact, pelvis and torso", () => {
        for (const view of views) {
            for (const bone of ["root", "shadow", "pelvis", "torso"]) expect(MELISANDRE_RIG.joints[view][bone], `${view} ${bone}`).toEqual(HUMANOID_RIG.joints[view][bone])
            expect(MELISANDRE_RIG.joints[view].root).toEqual(HUMANOID_FEET)
            // A longer neck: the head sits higher than on the generic humanoid.
            expect(MELISANDRE_RIG.joints[view].head.y, view).toBeLessThan(HUMANOID_RIG.joints[view].head.y)
        }
        // Narrower shoulders in the front view.
        const width = (rig: typeof HUMANOID_RIG) => rig.joints.front.upperArmR.x - rig.joints.front.upperArmL.x
        expect(width(MELISANDRE_RIG)).toBeLessThan(width(HUMANOID_RIG))
    })

    it("has every palm and halo flame phase as its own effect part, drawn in every view", () => {
        for (const view of views) {
            for (const phase of FLAME_PHASES) {
                for (const effect of [palmPhaseEffect(phase), haloPhaseEffect(phase)]) {
                    const phaseParts = MELISANDRE_SKIN.parts.filter((part) => part.view === view && part.effect === effect)
                    expect(phaseParts.length, `${view} ${effect}`).toBeGreaterThan(0)
                    for (const part of phaseParts) {
                        expect(part.layer, part.id).toBe("fx")
                        expect(MELISANDRE_SKIN.drawOrder[view]).toContain(part.id)
                    }
                }
            }
        }
    })

    it("flickers her flames one phase per tick, keeping the legacy frame count and impact of every clip", () => {
        const poses = MELISANDRE_POSES as Record<string, Pose>
        for (const action of ["attacking2", "casting"]) {
            expect(ticksOf(MELISANDRE_CLIPS, action).some((name) => name.includes("@")), action).toBe(true)
            expect(flickerProblems(MELISANDRE_CLIPS, poses, action), action).toEqual([])
        }
        for (const action of ["idle", "walking", "attacking1", "attacking2", "casting"] as const) {
            expect(ticksOf(MELISANDRE_CLIPS, action), action).toHaveLength(svgRow(action).usedFramesPerRow * (action === "idle" ? 2 : 1))
        }
        for (const action of attacks) {
            const clip = MELISANDRE_CLIPS.find((entry) => entry.action === action)!
            const impacts = clip.frames.flatMap((frame, index) => (frame.impact ? [clip.frames.slice(0, index).reduce((total, previous) => total + (previous.hold ?? 1), 0) + 1] : []))
            expect(impacts, action).toEqual([SVG_SPRITESHEET_IMPACT_FRAMES[action]])
        }
        // Each phase variant lights only its own phase, at the intensity of the pose it varies.
        for (const [name, pose] of Object.entries(poses).filter(([name]) => name.includes("@"))) {
            const phase = name.split("@")[1]
            for (const lit of [litPhases(pose, palmPhaseEffect), litPhases(pose, haloPhaseEffect)]) expect(lit.every((entry) => entry === phase), name).toBe(true)
        }
    })

    it("the channel loop wraps from its last tick to its first with a different flame phase", () => {
        const ticks = ticksOf(MELISANDRE_CLIPS, "casting")
        expect(ticks).toHaveLength(svgRow("casting").usedFramesPerRow)
        const phaseOf = (name: string) => litPhases((MELISANDRE_POSES as Record<string, Pose>)[name], haloPhaseEffect)
        expect(phaseOf(ticks[0])).toHaveLength(1)
        expect(phaseOf(ticks.at(-1)!)).toHaveLength(1)
        expect(phaseOf(ticks.at(-1)!)[0]).not.toBe(phaseOf(ticks[0])[0])
    })

    it("the flicker check fails when the same phase is repeated on every tick (mutation)", () => {
        // Every phase variant replaced by one that always lights phase "a" (the flicker frozen).
        const poses = { ...(MELISANDRE_POSES as Record<string, Pose>) }
        const freeze = (pose: Pose): Pose => {
            const effects: Record<string, number> = { ...pose.effects }
            for (const effect of [palmPhaseEffect, haloPhaseEffect]) {
                const lit = Math.max(...FLAME_PHASES.map((phase) => effects[effect(phase)] ?? 0))
                for (const phase of FLAME_PHASES) effects[effect(phase)] = phase === "a" ? lit : 0
            }
            return { ...pose, effects }
        }
        for (const [name, pose] of Object.entries(MELISANDRE_POSES)) if (name.includes("@")) poses[`${name.split("@")[0]}@frozen`] = freeze(pose)
        const frozen = MELISANDRE_CLIPS.map((clip) => ({ ...clip, frames: clip.frames.map((frame) => ({ ...frame, pose: frame.pose.replace(/@[abc]$/, "@frozen") })) }))
        expect(flickerProblems(frozen, poses, "casting").length).toBeGreaterThan(0)
        expect(flickerProblems(frozen, poses, "attacking2").length).toBeGreaterThan(0)
    })

    it("draws a stern adult face: no white highlights in the eyes, in front, profile or portrait", () => {
        for (const [file, id] of [["front.svg", "f-head"], ["side.svg", "s-head"]] as const) {
            const source = readFileSync(join(process.cwd(), "assets-src/creatures/melisandre/parts", file), "utf8")
            const head = source.slice(source.indexOf(`<g id="${id}">`), source.indexOf("</g>", source.indexOf(`<g id="${id}">`)))
            expect(head.length, id).toBeGreaterThan(0)
            expect(head, id).not.toMatch(/#fff(fff)?\b/i)
        }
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
