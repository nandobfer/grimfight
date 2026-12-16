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
import { groupCreatureFiles } from "../../vite/assetPreviewManifest.mjs"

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
})
