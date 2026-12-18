import { pilotsPreviewAsset, compareSources } from "../../src/preview/previewSources"
import type { PreviewAsset } from "../../src/preview/previewAssets"
import { CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
function assetPreviewManifestCreatures(): PreviewAsset[] {
    const plugin = assetPreviewManifest()
    const result = plugin.load(plugin.resolveId("virtual:asset-preview-manifest"))!
    return JSON.parse(result.slice("export default ".length)).creatures.map((asset: PreviewAsset) => ({...asset, type: "creature"}))
}
it("lists every rig exactly once, including transformations and oversized attacks", () => {
    const entries = assetPreviewManifestCreatures()
    expect(entries.map(entry => entry.name).sort()).toEqual(CREATURE_RIG_CATALOG.map(entry => entry.name).sort())
    for (const entry of entries) {
        expect(compareSources(entry).map(source => source.kind)).toEqual(["atlas"])
        if (["arthas", "lalatina", "statikk", "freud"].includes(entry.name)) expect(entry.atlas?.drawMargin).toBeGreaterThan(0)
    }
    expect(compareSources(pilotsPreviewAsset(entries)!)).toHaveLength(entries.length)
})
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
    compareCounterLabel,
    compareLayout,
    frameCounterLabel,
    isImpactFrame,
    overlayGeometry,
    PREVIEW_CREATURE_ORIGIN,
    PREVIEW_FRAME_SIZE,
    PREVIEW_ZOOM_LEVELS,
    PreviewPlaybackController,
    spriteAnchor,
    stepFrameIndex,
} from "../../src/preview/previewCompare"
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

import { assetPreviewManifest, groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"
import { missingAnimationNotice, PREVIEW_COLUMN_CHARACTERS, PREVIEW_MAX_CANVAS_SIZE, previewViewportSize } from "../../src/preview/previewCompare"

describe("preview comparison helpers", () => {
    it("separates the Demonic name and the impact counter at real scale", () => {
        const impact = frameCounterLabel(9, 13, 9)
        expect(compareCounterLabel("demonic", impact, 1)).toBe("demonic\n9/13 impacto")
        expect(compareCounterLabel("demonic", impact, 2)).toBe("demonic 9/13 impacto")
    })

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
        expect(scene.match(/frameRate: previewFrameRate\(/g)).toHaveLength(1)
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
    it("draws only the visible part of a grid wider than a WebGL viewport, in every zoom", () => {
        const pilots = pilotsPreviewAsset(assetPreviewManifestCreatures())!
        for (const zoom of PREVIEW_ZOOM_LEVELS) {
            const layout = compareLayout(zoom, 4, 5, compareSources(pilots).length, 64)
            for (const visible of [{ width: 1400, height: 900 }, { width: 9000, height: 9000 }]) {
                const canvas = previewViewportSize(layout, visible)
                expect(canvas.width).toBeLessThanOrEqual(Math.min(PREVIEW_MAX_CANVAS_SIZE, layout.width, visible.width))
                expect(canvas.height).toBeLessThanOrEqual(Math.min(PREVIEW_MAX_CANVAS_SIZE, layout.height, visible.height))
                expect(canvas.width).toBeGreaterThan(0)
            }
        }
        expect(previewViewportSize({ width: 300, height: 200 }, { width: 1000, height: 1000 })).toEqual({ width: 300, height: 200 })
        const source = readFileSync(join(process.cwd(), "src/preview/PreviewPhaserCanvas.tsx"), "utf8")
        expect(source).toContain("previewViewportSize(layout")
        expect(source).not.toMatch(/width: layout\.width,\s*height: layout\.height/)
        // The scroll area is capped at the canvas limit, so the canvas covers it whole and the camera,
        // which follows the scroll, reaches the far edge: grid - visible + canvas === grid.
        expect(source).toContain("maxWidth: PREVIEW_MAX_CANVAS_SIZE")
        // The canvas moves with the scroll so it stays over the visible area (the browser evidence
        // measures the canvas rectangle on the page).
        expect(source).toContain("viewport.style.transform = `translate(${scroll.x}px, ${scroll.y}px)`")
        expect(source).toContain("maxHeight: `min(${PREVIEW_MAX_CANVAS_SIZE}px, 100vh)`")
        const grid = compareLayout(4, 4, 5, 4, 64)
        const visible = { width: PREVIEW_MAX_CANVAS_SIZE - 15, height: 2000 }
        const canvas = previewViewportSize(grid, visible)
        expect(grid.width - visible.width + canvas.width).toBe(grid.width)
        expect(grid.height - visible.height + canvas.height).toBe(grid.height)
    })

    it("requires a named rig with a matching PNG and animation data", () => {
        const data = { meta: { creature: "mage" }, frames: {}, animations: {} }
        for (const base of ["mage", "mage-rig"]) {
            const pair = [`${base}.json`, `${base}.png`]
            expect(groupRigAtlasFiles(pair, () => data)).toEqual([{name: "mage", atlas: {json: pair[0], texture: pair[1]}}])
            expect(groupRigAtlasFiles(pair.slice(0,1), () => data)).toEqual([])
            expect(groupRigAtlasFiles(pair, () => ({meta: data.meta}))).toEqual([])
        }
    })
})
