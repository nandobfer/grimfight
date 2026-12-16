import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import {
    alignedFrameNumber,
    previewFrameRate,
    selectAnimationFrame,
    stepAnimationFrame,
    type SteppableAnimation,
    compareCell,
    compareLayout,
    frameCounterLabel,
    isImpactFrame,
    legacyImpactFrame,
    overlayGeometry,
    PREVIEW_CREATURE_ORIGIN,
    PREVIEW_FRAME_SIZE,
    PREVIEW_ZOOM_LEVELS,
    PreviewPlaybackController,
    spriteAnchor,
    stepFrameIndex,
} from "../../src/preview/previewCompare"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES, svgSpritesheetFrameRate } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { getJsonAtlasClipFrameRate, getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"

/** Animation state double with Phaser's frame list and explicit frame selection. */
class FakeAnims implements SteppableAnimation<{ name: string }> {
    readonly currentAnim: { frames: { name: string }[] }
    private index = 1

    constructor(names: readonly string[]) {
        this.currentAnim = { frames: names.map((name) => ({ name })) }
    }

    get currentFrame() {
        return { index: this.index }
    }

    setCurrentFrame(frame: { name: string }) {
        this.index = this.currentAnim.frames.indexOf(frame) + 1
    }
}

const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets/spritesheets/characters/dranho.json"), "utf8")) as JsonAtlasData & {
    animations: Record<string, string[]>
}

/** The compared pair of one action, as the comparison scene builds it (down direction). */
function pair(action: (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]) {
    const svg = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
    const atlasFrames = atlas.animations[`${action}_down`]
    return {
        svg: new FakeAnims(Array.from({ length: svg.usedFramesPerRow }, (_, index) => `svg-${index}`)),
        atlas: new FakeAnims(atlasFrames),
        svgImpact: legacyImpactFrame(action),
        atlasImpact: getJsonAtlasImpactFrames(atlas).get(action),
        svgSeconds: svg.usedFramesPerRow / previewFrameRate(action, svg.usedFramesPerRow, svgSpritesheetFrameRate(svg.usedFramesPerRow)),
        atlasSeconds: atlasFrames.length / previewFrameRate(action, atlasFrames.length, getJsonAtlasClipFrameRate(atlas, `${action}_down`, 12)),
    }
}
import { atlasLegacyVisual, groupCreatureFiles, groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"
import { legacyAnimationFrames, missingAnimationNotice, PREVIEW_COLUMN_CHARACTERS } from "../../src/preview/previewCompare"
import { compareSources, compareTitle, PILOTS_PREVIEW_NAME, pilotsPreviewAsset } from "../../src/preview/previewSources"
import type { PreviewAsset } from "../../src/preview/previewAssets"
import { parsePreviewRoute } from "../../src/preview/previewRoute"
import {
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_IMPACT_FRAMES,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcSpritesheetFrameRate,
    VANIA_ATTACK_ROW,
} from "../../src/game/creature/visual/LpcSpritesheetLayout"

describe("preview comparison helpers", () => {
    it("steps frames forward and backward, wrapping around the animation", () => {
        expect(stepFrameIndex(0, 4, 1)).toBe(1)
        expect(stepFrameIndex(3, 4, 1)).toBe(0)
        expect(stepFrameIndex(0, 4, -1)).toBe(3)
        expect(stepFrameIndex(2, 4, -6)).toBe(0)
        expect(stepFrameIndex(5, 0, 1)).toBe(0)
    })

    it("steps the animation the scene drives across both edges: first → last backward, last → first forward", () => {
        const anims = new FakeAnims(["a", "b", "c", "d"])

        expect(stepAnimationFrame(anims, -1)).toBe(4)
        expect(anims.currentFrame.index).toBe(4)
        expect(stepAnimationFrame(anims, 1)).toBe(1)
        expect(anims.currentFrame.index).toBe(1)
        expect(stepAnimationFrame(anims, 2)).toBe(3)
        expect(selectAnimationFrame(anims, 99)).toBe(4)
    })

    it("is the stepping path of the comparison scene (no Phaser previousFrame/nextFrame)", () => {
        const scene = readFileSync(join(process.cwd(), "src/preview/PreviewPhaserCanvas.tsx"), "utf8")
        expect(scene).toContain("stepAnimationFrame(entry.sprite.anims, command.delta)")
        expect(scene).toContain("selectAnimationFrame(entry.sprite.anims, alignedFrameNumber(command.to, entry.impactFrame))")
        expect(scene).not.toMatch(/\.(previousFrame|nextFrame)\(/)
        expect(scene.match(/frameRate: previewFrameRate\(/g)).toHaveLength(2)
    })

    it("keeps each compared pair in phase: same loop/attack length, aligned start, impacts on the same step", () => {
        for (const action of SVG_SPRITESHEET_ANIMATIONS.map((animation) => animation.key)) {
            const { svgSeconds, atlasSeconds } = pair(action)
            expect(atlasSeconds, action).toBeCloseTo(svgSeconds, 9)
        }

        for (const action of ["attacking1", "attacking2"] as const) {
            const { svg, atlas: rig, svgImpact, atlasImpact } = pair(action)
            // Paused out of phase, then realigned on the start and stepped to the impact.
            selectAnimationFrame(svg, 3)
            selectAnimationFrame(rig, 7)
            for (const anims of [svg, rig]) selectAnimationFrame(anims, alignedFrameNumber("start", undefined))
            for (let step = 1; step < svgImpact!; step++) for (const anims of [svg, rig]) stepAnimationFrame(anims, 1)

            expect(svg.currentFrame.index, action).toBe(svgImpact)
            expect(rig.currentFrame.index, action).toBe(atlasImpact)

            // "Ir ao impacto" puts both on their impact frames directly.
            selectAnimationFrame(svg, 1)
            selectAnimationFrame(rig, 2)
            selectAnimationFrame(svg, alignedFrameNumber("impact", svgImpact))
            selectAnimationFrame(rig, alignedFrameNumber("impact", atlasImpact))
            expect([svg.currentFrame.index, rig.currentFrame.index]).toEqual([svgImpact, atlasImpact])
        }
        expect(alignedFrameNumber("impact", undefined)).toBe(1)
    })

    it("marks the impact frame of the current SVG attacks and labels it", () => {
        expect(legacyImpactFrame("attacking1")).toBe(SVG_SPRITESHEET_IMPACT_FRAMES.attacking1)
        expect(legacyImpactFrame("attacking2")).toBe(SVG_SPRITESHEET_IMPACT_FRAMES.attacking2)
        expect(legacyImpactFrame("casting")).toBeUndefined()

        expect(isImpactFrame(4, 4)).toBe(true)
        expect(isImpactFrame(4, undefined)).toBe(false)
        expect(frameCounterLabel(4, 6, 4)).toBe("4/6 impacto")
        expect(frameCounterLabel(3, 6, 4)).toBe("3/6")
    })

    it("lays out both visuals of a cell side by side, inside the cell, at the selected zoom", () => {
        for (const zoom of PREVIEW_ZOOM_LEVELS) {
            const layout = compareLayout(zoom, 4, 5)
            expect(layout.spriteSize).toBe(PREVIEW_FRAME_SIZE * zoom)
            for (let row = 0; row < 5; row++) {
                for (let column = 0; column < 4; column++) {
                    const cell = compareCell(layout, row, column)
                    expect(cell.current.x + layout.spriteSize).toBeLessThan(cell.atlas.x)
                    expect(cell.current.x).toBeGreaterThanOrEqual(cell.x)
                    expect(cell.atlas.x + layout.spriteSize).toBeLessThanOrEqual(cell.x + cell.width)
                    expect(cell.current.y + layout.spriteSize).toBeLessThanOrEqual(cell.y + cell.height)
                    expect(cell.y + cell.height).toBeLessThanOrEqual(layout.height)
                    expect(cell.x + cell.width).toBeLessThanOrEqual(layout.width)
                }
            }
        }
    })

    it("anchors sprites on the creature origin and scales the guides with the zoom", () => {
        const box = { x: 100, y: 40 }
        const zoom = 4
        expect(spriteAnchor(box, zoom)).toEqual({
            x: box.x + PREVIEW_FRAME_SIZE * PREVIEW_CREATURE_ORIGIN.x * zoom,
            y: box.y + PREVIEW_FRAME_SIZE * PREVIEW_CREATURE_ORIGIN.y * zoom,
        })

        const geometry = overlayGeometry(box, zoom, { x: 32, y: 56 }, { x: 10, y: 8, w: 20, h: 30 })
        expect(geometry.frame).toEqual({ x: box.x, y: box.y, width: PREVIEW_FRAME_SIZE * zoom, height: PREVIEW_FRAME_SIZE * zoom })
        expect(geometry.feetY).toBe(box.y + 56 * zoom)
        expect(geometry.trim).toEqual({ x: box.x + 10 * zoom, y: box.y + 8 * zoom, width: 20 * zoom, height: 30 * zoom })
        expect(overlayGeometry(box, zoom).feetY).toBeUndefined()
    })

    it("drives playback: stepping pauses, every command reaches subscribers until they leave", () => {
        const controller = new PreviewPlaybackController()
        const received: string[] = []
        const unsubscribe = controller.subscribe((command) => received.push(command.type === "step" ? `step:${command.delta}` : command.type))

        controller.step(1)
        controller.step(-1)
        controller.setPlaying(true)
        controller.setOverlays(false)
        controller.setOverlays(false)
        controller.align("impact")

        expect(received).toEqual(["pause", "step:1", "step:-1", "play", "overlays", "pause", "align"])
        expect(controller.playing).toBe(false)
        expect(controller.overlays).toBe(false)

        unsubscribe()
        expect(controller.listenerCount).toBe(0)
        controller.setPlaying(true)
        expect(received).toHaveLength(7)
    })
})

describe("preview manifest creature grouping", () => {
    it("pairs an SVG with a rig atlas only when both PNG and JSON exist and the JSON is an atlas", () => {
        const groups = groupCreatureFiles(
            ["archer.json", "archer_original.png", "dranho.svg", "dranho.png", "dranho.json", "rogue.json", "nala.svg", "maximus.png", "lonely.png", "lonely.json"],
            (jsonFile: string) => jsonFile !== "lonely.json"
        )

        expect(groups).toEqual([
            { name: "dranho", svg: "dranho.svg", atlas: { texture: "dranho.png", json: "dranho.json" } },
            { name: "nala", svg: "nala.svg" },
        ])
    })

    it("finds the committed Dranho atlas next to its SVG", () => {
        const directory = join(process.cwd(), "public/assets/spritesheets/characters")
        const isAtlas = (file: string) => {
            const data = JSON.parse(readFileSync(join(directory, file), "utf8"))
            return Boolean(data.frames && data.animations)
        }
        const dranho = groupCreatureFiles(readdirSync(directory), isAtlas).find((group: { name: string }) => group.name === "dranho")

        expect(dranho).toEqual({ name: "dranho", svg: "dranho.svg", atlas: { texture: "dranho.png", json: "dranho.json" } })
    })

    it("pairs monster rig atlases with the legacy sheet named in their meta, and ignores the legacy sheets alone", () => {
        const atlases: Record<string, unknown> = {
            "zombie-rig.json": { frames: {}, animations: {}, meta: { creature: "zombie", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } } },
            "broken-rig.json": { frames: {}, animations: {}, meta: { creature: "broken" } },
        }
        const groups = groupRigAtlasFiles(["zombie.png", "zombie-rig.png", "zombie-rig.json", "skeleton.png", "broken-rig.png", "broken-rig.json"], (file: string) => atlases[file])

        expect(groups).toEqual([{ name: "zombie", atlas: { texture: "zombie-rig.png", json: "zombie-rig.json" }, legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } }])
        expect(atlasLegacyVisual({ meta: { legacy: { path: "x.svg", layout: "gif" } } })).toBeUndefined()
    })

    it("finds the committed zombie rig atlas and its LPC sheet", () => {
        const directory = join(process.cwd(), "public/assets/spritesheets/monsters")
        const read = (file: string) => JSON.parse(readFileSync(join(directory, file), "utf8"))
        const zombie = groupRigAtlasFiles(readdirSync(directory), read).find((group: { name: string }) => group.name === "zombie")

        expect(zombie).toEqual({ name: "zombie", atlas: { texture: "zombie-rig.png", json: "zombie-rig.json" }, legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } })
    })
})

describe("legacy layouts and the pilots view (GRI-36)", () => {
    it("reads the LPC rows of each direction, with the LPC rate and impact frames", () => {
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (let column = 0; column < 4; column++) {
                const frames = legacyAnimationFrames("lpc", animation.key, column)!
                expect(frames.start).toBe(animation.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
                expect(frames.end - frames.start + 1).toBe(animation.usedFramesPerRow)
                expect(frames.frameRate).toBe(lpcSpritesheetFrameRate(animation.usedFramesPerRow))
            }
        }
        expect(legacyImpactFrame("attacking2", "lpc")).toBe(LPC_SPRITESHEET_IMPACT_FRAMES.attacking2)
        expect(legacyAnimationFrames("lpc", "attacking2", 2)!.impactFrame).toBe(LPC_SPRITESHEET_IMPACT_FRAMES.attacking2)
    })

    it("writes the missing-animation notice in lines that fit one 64 px column at real scale", () => {
        for (const label of ["atual", "novo", "dranho", "zombie"]) {
            const notice = missingAnimationNotice(label)
            for (const line of [...notice.box.split("\n"), notice.counter]) expect(line.length, line).toBeLessThanOrEqual(PREVIEW_COLUMN_CHARACTERS)
            expect(notice.box).toContain("sem")
        }
    })

    it("reports no casting animation for an LPC sheet (the cell shows it as missing) but keeps the SVG one", () => {
        expect(legacyAnimationFrames("lpc", "casting", 0)).toBeUndefined()
        expect(legacyAnimationFrames("svg", "casting", 0)).toBeDefined()
        expect(legacyAnimationFrames("svg", "attacking1", 0)!.impactFrame).toBe(SVG_SPRITESHEET_IMPACT_FRAMES.attacking1)
    })

    it("compares legacy and atlas in a comparison, and every pilot atlas side by side in the pilots view", () => {
        const zombie: PreviewAsset = {
            type: "creature",
            name: "zombie",
            label: "zombie (LPC + atlas)",
            path: "/zombie.png",
            legacy: { path: "/zombie.png", layout: "lpc" },
            atlas: { texture: "/zombie-rig.png", json: "/zombie-rig.json" },
        }
        const iago: PreviewAsset = { ...zombie, name: "iago", legacy: { path: "/iago.svg", layout: "svg" }, atlas: { texture: "/iago.png", json: "/iago.json" } }
        const pilots: PreviewAsset = { type: "creature", name: "pilotos", label: "pilotos", path: "", pilots: [iago, zombie] }

        expect(compareSources(zombie).map((source) => [source.kind, source.label])).toEqual([
            ["legacy", "atual"],
            ["atlas", "novo"],
        ])
        expect(compareTitle(zombie, 1)).toContain("LPC")
        expect(compareSources(pilots).map((source) => [source.kind, source.label])).toEqual([
            ["atlas", "iago"],
            ["atlas", "zombie"],
        ])
        expect(new Set(compareSources(pilots).map((source) => source.key)).size).toBe(2)
    })

    it("lays out one frame box per sprite in each cell, without overlap", () => {
        const layout = compareLayout(1, 4, 5, 3)
        const cell = compareCell(layout, 1, 2)
        expect(cell.boxes).toHaveLength(3)
        for (let index = 1; index < cell.boxes.length; index++) expect(cell.boxes[index].x).toBeGreaterThanOrEqual(cell.boxes[index - 1].x + layout.spriteSize)
        expect(cell.boxes[2].x + layout.spriteSize).toBeLessThanOrEqual(cell.x + cell.width)
        expect(compareLayout(1, 4, 5).cellWidth).toBe(compareLayout(1, 4, 5, 2).cellWidth)
    })

    it("builds the pilots view from the creatures with a rig atlas, routed at /preview/creature-pilotos", () => {
        const creature = (name: string, atlas: boolean): PreviewAsset => ({
            type: "creature",
            name,
            label: name,
            path: `/${name}.svg`,
            ...(atlas ? { atlas: { texture: `/${name}.png`, json: `/${name}.json` } } : {}),
        })
        const view = pilotsPreviewAsset([creature("dranho", true), creature("nala", false), creature("iago", true), creature("zombie", true)])!

        expect(view.name).toBe(PILOTS_PREVIEW_NAME)
        expect(view.pilots!.map((pilot) => pilot.name)).toEqual(["dranho", "iago", "zombie"])
        expect(pilotsPreviewAsset([creature("dranho", true), creature("nala", false)])).toBeUndefined()
        expect(parsePreviewRoute(`/preview/creature-${PILOTS_PREVIEW_NAME}`)).toEqual({ type: "creature", name: PILOTS_PREVIEW_NAME })
    })
})

describe("an LPC class attacking on a row of its own (GRI-58, Vania)", () => {
    it("shows the row the class plays for both attacks, with its impact, and keeps the default rows for the rest", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            for (let column = 0; column < 4; column++) {
                const frames = legacyAnimationFrames("lpc", action, column, VANIA_ATTACK_ROW)!
                expect(frames.start).toBe(VANIA_ATTACK_ROW.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
                expect(frames.frameCount).toBe(VANIA_ATTACK_ROW.usedFramesPerRow)
                expect(frames.frameRate).toBe(lpcSpritesheetFrameRate(VANIA_ATTACK_ROW.usedFramesPerRow))
                expect(frames.impactFrame).toBe(VANIA_ATTACK_ROW.impactFrame)
            }
            expect(legacyImpactFrame(action, "lpc", VANIA_ATTACK_ROW)).toBe(VANIA_ATTACK_ROW.impactFrame)
        }
        expect(legacyAnimationFrames("lpc", "walking", 0, VANIA_ATTACK_ROW)).toEqual(legacyAnimationFrames("lpc", "walking", 0))
        expect(legacyAnimationFrames("lpc", "casting", 0, VANIA_ATTACK_ROW)).toBeUndefined()
        // An SVG visual never reads an LPC row.
        expect(legacyImpactFrame("attacking1", "svg", VANIA_ATTACK_ROW)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES.attacking1)
    })

    it("steps both attacks in phase with the legacy row, from the start to the impact on the same click", () => {
        const vania = JSON.parse(readFileSync(join(process.cwd(), "public/assets/spritesheets/characters/vania-rig.json"), "utf8")) as JsonAtlasData & { animations: Record<string, string[]> }
        const atlasImpacts = getJsonAtlasImpactFrames(vania)
        for (const action of ["attacking1", "attacking2"] as const) {
            for (const [column, direction] of ["up", "left", "down", "right"].entries()) {
                const legacyFrames = legacyAnimationFrames("lpc", action, column, VANIA_ATTACK_ROW)!
                const legacy = new FakeAnims(Array.from({ length: legacyFrames.frameCount }, (_, index) => `lpc-${legacyFrames.start + index}`))
                const rig = new FakeAnims(vania.animations[`${action}_${direction}`])
                for (const anims of [legacy, rig]) selectAnimationFrame(anims, alignedFrameNumber("start", undefined))
                for (let step = 1; step < legacyFrames.impactFrame!; step++) {
                    for (const anims of [legacy, rig]) stepAnimationFrame(anims, 1)
                    // Same position on every click, not only once both reach the impact.
                    expect(rig.currentFrame.index, `${action} ${direction} step ${step}`).toBe(legacy.currentFrame.index)
                }
                expect(legacy.currentFrame.index).toBe(legacyFrames.impactFrame)
                expect(rig.currentFrame.index, `${action} ${direction}`).toBe(atlasImpacts.get(action))
            }
        }
    })

    it("passes the row from the manifest to the legacy column of the comparison", () => {
        const vania: PreviewAsset = {
            type: "creature",
            name: "vania",
            label: "vania (LPC + atlas)",
            path: "/vania.png",
            legacy: { path: "/vania.png", layout: "lpc", attackRow: VANIA_ATTACK_ROW },
            atlas: { texture: "/vania-rig.png", json: "/vania-rig.json" },
        }
        const [legacy] = compareSources(vania)
        expect(legacy).toMatchObject({ kind: "legacy", layout: "lpc", attackRow: VANIA_ATTACK_ROW })
        const scene = readFileSync(join(process.cwd(), "src/preview/PreviewPhaserCanvas.tsx"), "utf8")
        expect(scene).toContain("legacyAnimationFrames(source.layout, animation.key, column, source.attackRow)")
    })

    it("accepts only a well-formed LPC attack row from the atlas meta", () => {
        const meta = (attackRow: unknown, layout = "lpc") => ({ meta: { legacy: { path: "spritesheets/characters/vania.png", layout, attackRow } } })
        expect(atlasLegacyVisual(meta(VANIA_ATTACK_ROW))).toEqual({ path: "spritesheets/characters/vania.png", layout: "lpc", attackRow: VANIA_ATTACK_ROW })
        expect(atlasLegacyVisual(meta(undefined))).toEqual({ path: "spritesheets/characters/vania.png", layout: "lpc" })
        for (const broken of [
            null,
            "row",
            { ...VANIA_ATTACK_ROW, startingFrame: VANIA_ATTACK_ROW.startingFrame + 1 },
            { ...VANIA_ATTACK_ROW, usedFramesPerRow: LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + 1 },
            { ...VANIA_ATTACK_ROW, impactFrame: 0 },
            { ...VANIA_ATTACK_ROW, impactFrame: VANIA_ATTACK_ROW.usedFramesPerRow + 1 },
        ]) {
            expect(atlasLegacyVisual(meta(broken)), JSON.stringify(broken)).toBeUndefined()
        }
        expect(atlasLegacyVisual(meta(VANIA_ATTACK_ROW, "svg"))).toBeUndefined()
    })

    it("lists an LPC character's `-rig` atlas under the creature it names, not as a creature of its own", () => {
        const fileNames = ["vania.png", "vania-rig.png", "vania-rig.json", "dranho.svg", "dranho.png", "dranho.json"]
        expect(groupCreatureFiles(fileNames, () => true).map((group: { name: string }) => group.name)).toEqual(["dranho"])

        const directory = join(process.cwd(), "public/assets/spritesheets/characters")
        const read = (file: string) => JSON.parse(readFileSync(join(directory, file), "utf8"))
        const vania = groupRigAtlasFiles(readdirSync(directory), read).find((group: { name: string }) => group.name === "vania")
        expect(vania).toEqual({
            name: "vania",
            atlas: { texture: "vania-rig.png", json: "vania-rig.json" },
            legacy: { path: "spritesheets/characters/vania.png", layout: "lpc", attackRow: VANIA_ATTACK_ROW },
        })
    })
})
