import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import type { Creature } from "../../src/game/creature/Creature"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { getJsonAtlasImpactFrames, parseJsonAtlasAnimationName, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_FRAME_SIZE,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    impactFraction,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { packingProblems } from "../../scripts/fire-atlas/pack"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

const root = process.cwd()
const entry = CREATURE_RIGS.find((creature) => creature.name === "dranho")!
const publicFile = (path: string) => join(root, "public/assets", path)
const atlas = JSON.parse(readFileSync(publicFile(entry.atlasPath), "utf8")) as JsonAtlasData & {
    clips: NonNullable<JsonAtlasData["clips"]>
    animations: Record<string, string[]>
    meta: { size: { w: number; h: number }; frameSize: { w: number; h: number }; feet: { x: number; y: number }; origin: { x: number; y: number } }
}
const actions = SVG_SPRITESHEET_ANIMATIONS.map((animation) => animation.key)
const directions = ["up", "left", "down", "right"]
const OPAQUE = 128

async function decodePng() {
    const { data, info } = await sharp(publicFile(entry.texturePath)).raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), width: info.width, height: info.height, channels: info.channels }
}

describe("Dranho rig atlas (committed PNG + JSON)", () => {
    it("has the five standard actions in the four directions, all frames present", () => {
        const expected = actions.flatMap((action) => directions.map((direction) => `${action}_${direction}`)).sort()
        expect(Object.keys(atlas.animations).sort()).toEqual(expected)

        for (const [name, frames] of Object.entries(atlas.animations)) {
            expect(() => parseJsonAtlasAnimationName(name)).not.toThrow()
            expect(frames.length).toBeGreaterThan(0)
            for (const frame of frames) expect(atlas.frames[frame], `${name} -> ${frame}`).toBeDefined()
        }
    })

    it("lists idle_down_0 first: the frame the creature (and its body) is created with", () => {
        expect(Object.keys(atlas.frames)[0]).toBe(entry.initialFrame)
        expect(entry.initialFrame).toBe("idle_down_0")
    })

    it("keeps every frame at the full 64x64 source size, trimmed inside it and away from its border", () => {
        for (const [name, frame] of Object.entries(atlas.frames)) {
            expect(frame.sourceSize, name).toEqual({ w: SVG_SPRITESHEET_FRAME_SIZE, h: SVG_SPRITESHEET_FRAME_SIZE })
            const trim = frame.spriteSourceSize!
            expect(trim.x, name).toBeGreaterThan(0)
            expect(trim.y, name).toBeGreaterThan(0)
            expect(trim.x + trim.w, name).toBeLessThan(SVG_SPRITESHEET_FRAME_SIZE)
            expect(trim.y + trim.h, name).toBeLessThan(SVG_SPRITESHEET_FRAME_SIZE)
            expect(frame.frame.w).toBe(trim.w)
            expect(frame.frame.h).toBe(trim.h)
        }
    })

    it("packs frames inside the page without overlaps", () => {
        const rects = new Map<string, { id: string; x: number; y: number; width: number; height: number }>()
        for (const frame of Object.values(atlas.frames)) {
            const { x, y, w, h } = frame.frame
            rects.set(`${x},${y},${w},${h}`, { id: `${x},${y}`, x, y, width: w, height: h })
        }
        expect(packingProblems({ width: atlas.meta.size.w, height: atlas.meta.size.h, placements: [...rects.values()] }, 1)).toEqual([])
    })

    it("is an RGBA page, transparent outside the frame rectangles, with visible pixels in every frame", async () => {
        const png = await decodePng()
        expect(png.channels).toBe(4)
        expect({ w: png.width, h: png.height }).toEqual(atlas.meta.size)

        const covered = new Uint8Array(png.width * png.height)
        for (const [name, frame] of Object.entries(atlas.frames)) {
            let visible = 0
            for (let y = frame.frame.y; y < frame.frame.y + frame.frame.h; y++) {
                for (let x = frame.frame.x; x < frame.frame.x + frame.frame.w; x++) {
                    covered[y * png.width + x] = 1
                    if (png.data[(y * png.width + x) * 4 + 3] > 0) visible++
                }
            }
            expect(visible, name).toBeGreaterThan(0)
        }
        let strayPixels = 0
        for (let index = 0; index < covered.length; index++) if (!covered[index] && png.data[index * 4 + 3] !== 0) strayPixels++
        expect(strayPixels).toBe(0)
    })

    it("keeps the feet pivot of the current SVG and the game's creature origin", () => {
        const svg = readFileSync(publicFile(entry.legacySvgPath), "utf8")
        const shadow = /<ellipse id="dranho-shadow" cx="([\d.]+)" cy="([\d.]+)"/.exec(svg)!
        expect(atlas.meta.feet).toEqual({ x: Number(shadow[1]), y: Number(shadow[2]) })
        expect(atlas.meta.origin).toEqual(entry.origin)

        const creature = readFileSync(join(root, "src/game/creature/Creature.ts"), "utf8")
        expect(creature).toContain(`this.setOrigin(${entry.origin.x}, ${entry.origin.y})`)
    })

    it("stands on the same ground row in every idle, attack and channel frame (no origin jumps)", async () => {
        const png = await decodePng()
        const groundRows = new Set<number>()
        for (const [name, frames] of Object.entries(atlas.animations)) {
            if (name.startsWith("walking")) continue
            for (const frameName of new Set(frames)) {
                const frame = atlas.frames[frameName]
                let lowest = -1
                for (let y = 0; y < frame.frame.h; y++) {
                    for (let x = 0; x < frame.frame.w; x++) {
                        if (png.data[((frame.frame.y + y) * png.width + frame.frame.x + x) * 4 + 3] >= OPAQUE) lowest = y
                    }
                }
                groundRows.add(frame.spriteSourceSize!.y + lowest)
            }
        }
        expect(groundRows.size).toBe(1)
        const [groundRow] = groundRows
        expect(Math.abs(groundRow - atlas.meta.feet.y)).toBeLessThanOrEqual(1)
    })

    it("lands attacks at the same moment and loops at the same length as the current SVG visual", () => {
        const impacts = getJsonAtlasImpactFrames(atlas)
        expect([...impacts.keys()].sort()).toEqual(["attacking1", "attacking2"])

        for (const direction of directions) {
            for (const action of ["attacking1", "attacking2"] as const) {
                const frames = atlas.animations[`${action}_${direction}`]
                expect(impactFraction(impacts.get(action)!, frames.length)).toBeCloseTo(svgSpritesheetImpactFraction(action), 9)
            }
            for (const action of ["idle", "walking", "casting"] as const) {
                const name = `${action}_${direction}` as const
                const frameRate = atlas.clips[name]!.frameRate!
                expect(Math.abs(atlas.animations[name].length / frameRate - svgSpritesheetCycleSeconds(action))).toBeLessThanOrEqual(1 / frameRate + 1e-9)
            }
        }
    })

    it("marks the right direction as the mirror of the left one", () => {
        for (const action of actions) {
            expect(atlas.clips[`${action}_right`]?.mirroredFrom).toBe("left")
            expect(atlas.clips[`${action}_left`]?.mirroredFrom).toBeUndefined()
        }
    })

    it("uses less RGBA texture memory than the SVG spritesheet it replaces, as recorded in the inventory", () => {
        const svgPage = SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW * SVG_SPRITESHEET_FRAME_SIZE * SVG_SPRITESHEET_ANIMATIONS.length * 4 * SVG_SPRITESHEET_FRAME_SIZE * 4
        const atlasPage = atlas.meta.size.w * atlas.meta.size.h * 4
        expect(atlasPage).toBeLessThan(svgPage)

        const inventory = JSON.parse(readFileSync(join(root, "docs/evidence/gri-35/inventory.json"), "utf8"))
        const row = inventory.creatures.find((creature: { creature: string }) => creature.creature === "dranho")
        expect(row.before.rgbaBytes).toBe(svgPage)
        expect(row.after.rgbaBytes).toBe(atlasPage)
    })

    it("loads through JsonAtlasCreatureVisualDefinition without manual changes", () => {
        const anims = new FakeAnimationManager()
        const impacts = new Map<string, number>()
        const host = {
            name: "dranho",
            scene: { anims, cache: { json: { get: () => atlas } } },
            setAttackAnimationImpactFrame: (action: string, frame: number) => impacts.set(action, frame),
        } as unknown as Creature

        JsonAtlasCreatureVisualDefinition.character("dranho", entry.initialFrame).createAnimations(host)

        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey("dranho", action, direction))
                expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(atlas.animations[`${action}_${direction}`])
                expect(animation.frameRate).toBe(atlas.clips[`${action}_${direction}` as keyof typeof atlas.clips]!.frameRate)
            }
        }
        expect(Object.fromEntries(impacts)).toEqual(Object.fromEntries(getJsonAtlasImpactFrames(atlas)))
    })
})
