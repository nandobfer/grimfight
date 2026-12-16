import { describe, expect, it, vi, afterEach } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-60: Frank on his rig atlas and on his legacy LPC sheet, built for real on the Phaser runtime stub.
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
import { Frank } from "../../src/game/creature/classes/Frank"
import { FRANK_ATTACK_ROW } from "../../src/game/creature/classes/FrankAttack"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_THRUST_ROW, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { FRANK_POSES, FRANK_SKIN } from "../../assets-src/creatures/frank/frank.skin"
import { extractSvgContent } from "../../scripts/creature-rig/compose"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths("frank", "character", "lpc").atlasPath), "utf8")) as JsonAtlasData

function buildFrank(scene: Game): Frank {
    return CharacterRegistry.create("frank", scene, `frank-${Math.random()}`) as Frank
}

const registered = CreatureVisualRegistry.get("frank")!
afterEach(() => {
    CreatureVisualRegistry.register("frank", registered)
    vi.restoreAllMocks()
})

describe("Frank's attack contract (GRI-60)", () => {
    it("reuses the LPC thrust row, landing later than the LPC default", () => {
        expect(FRANK_ATTACK_ROW.startingFrame).toBe(LPC_SPRITESHEET_THRUST_ROW.startingFrame)
        expect(FRANK_ATTACK_ROW.usedFramesPerRow).toBe(LPC_SPRITESHEET_THRUST_ROW.usedFramesPerRow)
        expect(FRANK_ATTACK_ROW.impactFrame).toBeGreaterThan(LPC_SPRITESHEET_THRUST_ROW.impactFrame)
        expect(FRANK_ATTACK_ROW.impactFrame).toBeLessThanOrEqual(FRANK_ATTACK_ROW.usedFramesPerRow)
    })

    it("picks attacking1/attacking2 like the other classes (no own `attacking` animation)", () => {
        const source = readFileSync(join(process.cwd(), "src/game/creature/classes/Frank.ts"), "utf8")
        expect(source).not.toMatch(/getAttackingAnimation/)
        const { scene } = createCreatureScene()
        const frank = buildFrank(scene)
        for (let pick = 0; pick < 20; pick++) expect(attacks).toContain(frank.getAttackingAnimation())
    })
})

/** The art of one part: its group plus every `<use>` target it pulls in, as the exporter composes it. */
function partArt(defs: string, id: string, seen = new Set<string>()): string {
    if (seen.has(id)) return ""
    seen.add(id)
    const start = defs.search(new RegExp(`<g id="${id}"[\\s>]`))
    if (start < 0) return ""
    let depth = 0
    const tag = /<(\/?)g[\s>]/g
    tag.lastIndex = start
    let end = defs.length
    for (let match = tag.exec(defs); match; match = tag.exec(defs)) {
        depth += match[1] ? -1 : 1
        if (depth === 0) {
            end = match.index + match[0].length
            break
        }
    }
    const group = defs.slice(start, end)
    const used = [...group.matchAll(/href="#([^"]+)"/g)].map((match) => partArt(defs, match[1], seen))
    return [group, ...used].join("\n")
}

describe("Frank's rig skin", () => {
    it("wears torn, bloody clothes in every view, on every part every clip draws", () => {
        const dir = join(process.cwd(), "assets-src/creatures/frank")
        const defs = FRANK_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(dir, source), "utf8"))).join("\n")
        const kit: Record<string, RegExp> = {
            torso: /#fr-shirt\b/,
            upperArmL: /#fr-shirt(-far)?\b/,
            upperArmR: /#fr-shirt(-far)?\b/,
            pelvis: /#fr-pants\b/,
            thighL: /#fr-pants(-far)?\b/,
            thighR: /#fr-pants(-far)?\b/,
            shinL: /#fr-pants(-far)?\b/,
            shinR: /#fr-pants(-far)?\b/,
        }
        for (const view of ["front", "back", "side"] as const) {
            const drawn = new Set(FRANK_SKIN.drawOrder[view])
            for (const [bone, cloth] of Object.entries(kit)) {
                const parts = FRANK_SKIN.parts.filter((part) => part.view === view && part.bone === bone)
                expect(parts.length, `${view} ${bone}`).toBeGreaterThan(0)
                for (const part of parts) {
                    expect(drawn.has(part.id), `${part.id} is drawn`).toBe(true)
                    expect(partArt(defs, part.id), `${part.id} is clothed`).toMatch(cloth)
                }
            }
            const torso = FRANK_SKIN.parts.find((part) => part.view === view && part.bone === "torso")!
            expect(partArt(defs, torso.id), `${torso.id} is bloodied`).toMatch(/#fr-blood\b/)
        }
    })

    it("exports his portrait from the first idle pose in the front view", () => {
        const firstIdle = FRANK_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(FRANK_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })

    it("draws the impact jolt over the head when he strikes facing away (up)", () => {
        const back = FRANK_SKIN.drawOrder.back
        expect(back.indexOf("b-jolt")).toBeGreaterThan(back.indexOf("b-head"))
        for (const pose of ["atk1_grab", "atk2_hook"]) {
            // The jolt leaves the head's column (beside the raised striking hand).
            expect(Math.abs(FRANK_POSES[pose].views?.back?.fxHand?.x ?? 0), pose).toBeGreaterThan(8)
        }
    })
})

describe("Frank on his rig atlas", () => {
    it("is registered with the atlas written next to his LPC sheet", () => {
        const visual = CreatureVisualRegistry.get("frank")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("frank")
    })

    it("plays both strikes from the atlas, each landing once on the impact frame the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const frank = buildFrank(scene)
        const impacts = getJsonAtlasImpactFrames(atlas)
        expect(anims.exists(creatureAnimationKey("frank", "attacking", "down"))).toBe(false)

        for (const action of attacks) {
            expect(frank.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            const key = creatureAnimationKey("frank", action, "down")
            const frames = anims.get(key).frames
            expect(frames.map((frame) => frame.textureFrame)).toEqual(atlas.animations![`${action}_down`])

            const hits: number[] = []
            Object.assign(frank, { anims: { get: () => null }, play: () => frank })
            frank.onAnimationFrame(key, frank.getAttackAnimationImpactFrame(action), () => hits.push(1))
            for (let index = 1; index <= frames.length; index++) frank.emit("animationupdate", { key }, { index })
            frank.emit("animationcomplete")
            expect(hits).toEqual([1])
        }
    })

    it("drains life on every third landed attack, whichever strike lands", () => {
        const { scene } = createCreatureScene()
        const frank = buildFrank(scene)
        const target = buildFrank(scene) as Creature
        frank.target = target
        vi.spyOn(Object.getPrototypeOf(Frank.prototype) as { landAttack: () => void }, "landAttack").mockImplementation(() => undefined)
        const drain = vi.spyOn(frank, "drainLife").mockImplementation(() => undefined)

        for (let attack = 1; attack <= 7; attack++) frank.landAttack()

        expect(drain).toHaveBeenCalledTimes(2)
        expect(drain).toHaveBeenCalledWith(target)
    })
})

describe("Frank back on his legacy LPC sheet (debug menu)", () => {
    it("plays the thrust row in both attacks, with the class's impact frame, under the same keys", () => {
        const legacy = migratedCreatureVisual("frank", new Set(["frank"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("frank")
        CreatureVisualRegistry.register("frank", legacy)

        const { scene, anims } = createCreatureScene()
        const frank = buildFrank(scene)

        for (const action of attacks) {
            expect(frank.getAttackAnimationImpactFrame(action)).toBe(FRANK_ATTACK_ROW.impactFrame)
            for (const [column, direction] of directions.entries()) {
                const frames = anims.get(creatureAnimationKey("frank", action, direction)).frames
                const start = FRANK_ATTACK_ROW.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: FRANK_ATTACK_ROW.usedFramesPerRow }, (_, index) => start + index))
            }
        }
        expect(anims.exists(creatureAnimationKey("frank", "casting", "down"))).toBe(false)
    })

    it("a saved Frank comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = buildFrank(scene)
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("frank", migratedCreatureVisual("frank", new Set(["frank"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("frank", reloaded, dto.id) as Frank
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
