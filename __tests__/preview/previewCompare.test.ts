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
import { assetPreviewManifest, atlasLegacyVisual, groupCreatureFiles, groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"
import { FREUD_ATTACK_SHEET, STATIKK_ATTACK_SHEET, LEGACY_ATTACK_ACTIONS, LEGACY_ATTACK_SHEETS, legacyAttackRow } from "../../src/game/creature/visual/LegacyAttackSheets"
import { legacyAnimationFrames, missingAnimationNotice, PREVIEW_COLUMN_CHARACTERS, PREVIEW_MAX_CANVAS_SIZE, PREVIEW_ZOOM_LEVELS, previewViewportSize } from "../../src/preview/previewCompare"

import { LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING } from "../../src/game/creature/visual/LpcSpellcasterLayout"

function assetPreviewManifestCreatures() {
    const plugin = assetPreviewManifest()
    return JSON.parse(plugin.load(plugin.resolveId("virtual:asset-preview-manifest")!)!.replace(/^export default /, "")).creatures
}
import { compareSources, compareTitle, PILOTS_PREVIEW_NAME, pilotsPreviewAsset } from "../../src/preview/previewSources"
import type { PreviewAsset } from "../../src/preview/previewAssets"
import { parsePreviewRoute } from "../../src/preview/previewRoute"
import {
    LPC_SHOOT_ATTACK_ROWS,
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_IMPACT_FRAMES,
    LPC_SPRITESHEET_SHOOT_ANIMATION,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcSpritesheetFrameRate,
    VANIA_ATTACK_ROW,
    VANIA_ATTACK_ROWS,
} from "../../src/game/creature/visual/LpcSpritesheetLayout"

it.each(["demonic", "skeleton_archer"])("compares both %s attacks to the real legacy shooting row in all directions", name => {
    const directory = join(process.cwd(), "public/assets/spritesheets/monsters")
    const groups = groupRigAtlasFiles(readdirSync(directory), (file: string) => JSON.parse(readFileSync(join(directory, file), "utf8")))
    const { legacy } = groups.find((group: { name: string }) => group.name === name)!
    expect(legacy.attacks).toEqual(LPC_SHOOT_ATTACK_ROWS)
    expect(legacy.casting).toBeUndefined()
    const row = LPC_SPRITESHEET_SHOOT_ANIMATION
    for (const action of ["attacking1", "attacking2"]) {
        for (let column = 0; column < 4; column++) {
            const start = row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            expect(legacyAnimationFrames("lpc", action, column, undefined, legacy.attacks)).toMatchObject({
                start,
                end: start + row.usedFramesPerRow - 1,
                frameCount: row.usedFramesPerRow,
                impactFrame: row.impactFrame,
            })
        }
    }
    expect(legacyAnimationFrames("lpc", "casting", 0, undefined, legacy.attacks)).toBeUndefined()
    const invalid = { ...legacy, attacks: { ...LPC_SHOOT_ATTACK_ROWS, attacking2: { ...row, impactFrame: row.usedFramesPerRow + 1 } } }
    expect(atlasLegacyVisual({ meta: { legacy: invalid } })).not.toHaveProperty("attacks")
})

it("uses the bow row declared by Laherce's committed rig atlas in both legacy attacks", () => {
    const directory = join(process.cwd(), "public/assets/spritesheets/characters")
    const files = readdirSync(directory).filter((file) => file.startsWith("laherce"))
    const groups = groupCreatureFiles(files, (file: string) => JSON.parse(readFileSync(join(directory, file), "utf8")))
    expect(groups.map((group: { name: string }) => group.name)).toEqual(["laherce"])
    const [laherce] = groups
    expect(laherce.atlas).toEqual({ texture: "laherce-rig.png", json: "laherce-rig.json" })
    expect(laherce.legacy).toMatchObject({ path: "spritesheets/characters/laherce.png", layout: "lpc", attacks: LPC_SHOOT_ATTACK_ROWS })
    for (const action of ["attacking1", "attacking2"] as const) {
        const row = LPC_SHOOT_ATTACK_ROWS[action]
        for (let column = 0; column < 4; column++) {
            const start = row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            expect(legacyAnimationFrames("lpc", action, column, undefined, laherce.legacy.attacks)).toMatchObject({
                start,
                end: start + row.usedFramesPerRow - 1,
                frameCount: row.usedFramesPerRow,
                impactFrame: row.impactFrame,
            })
        }
    }
    expect(legacyAnimationFrames("lpc", "casting", 0, undefined, laherce.legacy.attacks)).toBeUndefined()
    const invalid = { ...laherce.legacy, attacks: { ...LPC_SHOOT_ATTACK_ROWS, attacking1: { ...LPC_SHOOT_ATTACK_ROWS.attacking1, impactFrame: 0 } } }
    expect(atlasLegacyVisual({ meta: { legacy: invalid } })).not.toHaveProperty("attacks")
})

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
    it("compares Slime with its live procedural source and lists one atlas among the pilots", () => {
        const plugin = assetPreviewManifest()
        const manifest = JSON.parse(plugin.load(plugin.resolveId("virtual:asset-preview-manifest")!)!.replace(/^export default /, ""))
        const pilots = pilotsPreviewAsset(manifest.creatures)!.pilots!
        const matches = pilots.filter(({ name }) => name === "slime" || name === "slime-rig")
        expect(matches).toHaveLength(1)
        expect(matches[0].legacy).toEqual({ layout: "procedural" })
        expect(compareSources(matches[0])).toMatchObject([{ kind: "legacy", layout: "procedural" }, { kind: "atlas", texture: expect.stringContaining("/slime-rig.png?") }])
    })
    it.each(LEGACY_ATTACK_SHEETS.map((sheet) => [sheet.creature, sheet] as const))("serves %s by creature name with both legacy sheets and the atlas drawing margin", (creature, sheet) => {
        const plugin = assetPreviewManifest()
        const id = plugin.resolveId("virtual:asset-preview-manifest")!
        const manifest = JSON.parse(plugin.load(id)!.replace(/^export default /, ""))
        const asset = manifest.creatures.find(({ name }: { name: string }) => name === creature)
        expect(asset.atlas.texture).toMatch(new RegExp(`/${creature}-rig\\.png\\?v=`))
        expect(asset.atlas.drawMargin).toBe(64)
        expect(asset.legacy.path).toMatch(new RegExp(`/${creature}\\.png\\?v=`))
        expect(asset.legacy.attack.path).toMatch(new RegExp(`/${sheet.path.split("/").pop()!.replace(".", "\\.")}\\?v=`))
        // Listed once, under the creature name (never as `<name>-rig`).
        expect(manifest.creatures.filter(({ name }: { name: string }) => name === creature || name === `${creature}-rig`).map(({ name }: { name: string }) => name)).toEqual([creature])
        expect(pilotsPreviewAsset(manifest.creatures)?.pilots?.map(({ name }) => name)).toContain(creature)

        for (const action of LEGACY_ATTACK_ACTIONS) {
            // Each attack shows its own row when the sheet declares one per attack (Freud), else the single row.
            const row = legacyAttackRow(sheet, action)
            for (let column = 0; column < 4; column++) {
                expect(legacyAnimationFrames("lpc", action, column, asset.legacy.attack)).toMatchObject({
                    start: row.startingFrame + column * sheet.totalFramesPerRow,
                    end: row.startingFrame + column * sheet.totalFramesPerRow + row.usedFramesPerRow - 1,
                    frameCount: row.usedFramesPerRow,
                    impactFrame: row.impactFrame,
                    attack: { frameSize: sheet.frameSize, origin: sheet.origin },
                })
            }
        }
        expect(legacyAnimationFrames("lpc", "casting", 0, asset.legacy.attack)).toBeUndefined()
        const layout = compareLayout(2, 4, 5, 2, asset.atlas.drawMargin)
        expect(compareCell(layout, 0, 0).atlas.x - compareCell(layout, 0, 0).current.x).toBeGreaterThan(192 * 2)
    })

    it.each([FREUD_ATTACK_SHEET, STATIKK_ATTACK_SHEET].map((sheet) => [sheet.creature, sheet] as const))("shows each %s attack from its own row of the legacy sheet, frame for frame (GRI-68, GRI-55)", (_creature, sheet) => {
        expect(sheet.rows).toBeDefined()
        expect(sheet.rows!.attacking1.startingFrame).not.toBe(sheet.rows!.attacking2.startingFrame)
        for (const action of LEGACY_ATTACK_ACTIONS) {
            const row = sheet.rows![action]
            for (let column = 0; column < 4; column++) {
                const shown = legacyAnimationFrames("lpc", action, column, sheet)!
                const sequence = Array.from({ length: shown.end - shown.start + 1 }, (_, index) => shown.start + index)
                const first = row.startingFrame + column * sheet.totalFramesPerRow
                expect(sequence).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => first + index))
                // Never past the row: the last frame stays on the same sheet row as the first.
                expect(Math.floor(shown.end / sheet.totalFramesPerRow)).toBe(Math.floor(shown.start / sheet.totalFramesPerRow))
                expect(shown.impactFrame).toBe(row.impactFrame)
            }
        }
        expect(legacyAnimationFrames("lpc", "casting", 0, sheet)).toBeUndefined()
    })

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

    it("groups the committed Megumin atlas by creature and compares her spellcast attack", () => {
        const directory = join(process.cwd(), "public/assets/spritesheets/characters")
        const data = JSON.parse(readFileSync(join(directory, "megumin-rig.json"), "utf8"))
        expect(groupCreatureFiles(["megumin.png", "megumin-rig.png", "megumin-rig.json"], (file: string) => (file === "megumin-rig.json" ? data : undefined))).toEqual([
            {
                name: "megumin",
                atlas: { texture: "megumin-rig.png", json: "megumin-rig.json" },
                legacy: { path: "spritesheets/characters/megumin.png", layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS, casting: LPC_SPELLCASTER_CASTING },
            },
        ])
        const legacy = atlasLegacyVisual(data)!
        expect(legacy).toEqual({ path: "spritesheets/characters/megumin.png", layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS, casting: LPC_SPELLCASTER_CASTING })
        // Her casting column shows the shoot row her class extracts (GRI-59).
        expect(legacyAnimationFrames(legacy.layout, "casting", 2, undefined, legacy.attacks, legacy.casting)).toMatchObject({
            start: LPC_SPELLCASTER_CASTING.startingFrame + 2 * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
            frameCount: LPC_SPELLCASTER_CASTING.usedFramesPerRow,
        })
        // A malformed casting row is dropped, the attack rows stay.
        const broken = { ...data, meta: { ...data.meta, legacy: { ...data.meta.legacy, casting: { startingFrame: -1, usedFramesPerRow: 13 } } } }
        expect(atlasLegacyVisual(broken)).toEqual({ path: "spritesheets/characters/megumin.png", layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS })
        for (const action of ["attacking1", "attacking2"] as const) {
            const row = LPC_SPELLCASTER_ATTACK_ROWS[action]
            for (let column = 0; column < 4; column++) {
                expect(legacyAnimationFrames(legacy.layout, action, column, undefined, legacy.attacks)).toMatchObject({
                    start: row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
                    frameCount: row.usedFramesPerRow,
                    frameRate: lpcSpritesheetFrameRate(row.usedFramesPerRow),
                    impactFrame: row.impactFrame,
                })
            }
        }
    })

    it("pairs an SVG with a rig atlas only when both PNG and JSON exist and the JSON is an atlas", () => {
        const groups = groupCreatureFiles(
            ["archer.json", "archer_original.png", "dranho.svg", "dranho.png", "dranho.json", "rogue.json", "nala.svg", "maximus.png", "lonely.png", "lonely.json"],
            (jsonFile: string) => jsonFile === "dranho.json" ? { frames: {}, animations: {} } : undefined
        )

        expect(groups).toEqual([
            { name: "dranho", svg: "dranho.svg", atlas: { texture: "dranho.png", json: "dranho.json" } },
            { name: "nala", svg: "nala.svg" },
        ])
    })

    it("finds the committed Dranho atlas next to its SVG", () => {
        const directory = join(process.cwd(), "public/assets/spritesheets/characters")
        const readAtlas = (file: string) => {
            const data = JSON.parse(readFileSync(join(directory, file), "utf8"))
            return data.frames && data.animations ? data : undefined
        }
        const dranho = groupCreatureFiles(readdirSync(directory), readAtlas).find((group: { name: string }) => group.name === "dranho")

        expect(dranho).toMatchObject({ name: "dranho", svg: "dranho.svg", atlas: { texture: "dranho.png", json: "dranho.json" } })
    })

    it.each(["skeleton_cryomancer", "skeleton_pyromancer", "skeleton_drainer", "skeleton_necromancer"])("compares both %s attacks to spellcast without inventing an LPC casting loop", name => {
        const plugin = assetPreviewManifest()
        const manifest = JSON.parse(plugin.load(plugin.resolveId("virtual:asset-preview-manifest")).replace(/^export default /, ""))
        const creatures: PreviewAsset[] = manifest.creatures.map((asset: Omit<PreviewAsset, "type">) => ({ ...asset, type: "creature" }))
        expect(pilotsPreviewAsset(creatures)?.pilots?.filter(asset => asset.name.startsWith(name))).toHaveLength(1)
        const [legacy] = compareSources(creatures.find(asset => asset.name === name)!)
        if (legacy.kind !== "legacy") throw new Error(`Missing ${name} LPC`)
        expect(legacy.attacks).toEqual(LPC_SPELLCASTER_ATTACK_ROWS)
        for (let column = 0; column < 4; column++) {
            const frames = (action: string) => legacyAnimationFrames(legacy.layout, action, column, legacy.attack, legacy.attacks, legacy.casting)
            expect(frames("casting")).toBeUndefined()
            for (const key of ["attacking1", "attacking2"] as const) {
                const row = LPC_SPELLCASTER_ATTACK_ROWS[key]
                const start = row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(frames(key)).toMatchObject({ start, end: start + row.usedFramesPerRow - 1, frameCount: row.usedFramesPerRow, impactFrame: row.impactFrame })
            }
        }
    })

    it("publishes Jadis under her creature name and compares the spellcast attack rows her class plays", () => {
        const plugin = assetPreviewManifest()
        const manifest = JSON.parse(plugin.load(plugin.resolveId("virtual:asset-preview-manifest")).replace(/^export default /, ""))
        const creatures: PreviewAsset[] = manifest.creatures.map((asset: Omit<PreviewAsset, "type">) => ({ ...asset, type: "creature" }))
        expect(creatures.some((asset) => asset.name === "jadis-rig")).toBe(false)
        const jadis = creatures.find((asset) => asset.name === "jadis")!
        expect(jadis.path).toMatch(/\/jadis\.png\?v=/)
        expect(jadis.atlas?.texture).toMatch(/\/jadis-rig\.png\?v=/)
        const [legacy] = compareSources(jadis)
        if (legacy.kind !== "legacy") throw new Error("Jadis is missing her LPC comparison")
        expect(legacy.layout).toBe("lpc")
        expect(legacy.attacks).toEqual(LPC_SPELLCASTER_ATTACK_ROWS)
        for (const key of ["attacking1", "attacking2"] as const) {
            const row = LPC_SPELLCASTER_ATTACK_ROWS[key]
            for (let column = 0; column < 4; column++) {
                expect(legacyAnimationFrames(legacy.layout, key, column, legacy.attack, legacy.attacks)).toMatchObject({
                    start: row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
                    frameCount: row.usedFramesPerRow,
                    impactFrame: row.impactFrame,
                })
            }
        }
        expect(pilotsPreviewAsset(creatures)?.pilots?.map((asset) => asset.name)).toContain("jadis")
    })

    it("compares all five of Melo's legacy actions: the spellcast row in both attacks and the shoot row as casting (GRI-67)", () => {
        const plugin = assetPreviewManifest()
        const manifest = JSON.parse(plugin.load(plugin.resolveId("virtual:asset-preview-manifest")).replace(/^export default /, ""))
        const creatures: PreviewAsset[] = manifest.creatures.map((asset: Omit<PreviewAsset, "type">) => ({ ...asset, type: "creature" }))
        expect(creatures.some((asset) => asset.name === "melo-rig")).toBe(false)
        const melo = creatures.find((asset) => asset.name === "melo")!
        expect(melo.path).toMatch(/\/melo\.png\?v=/)
        expect(melo.atlas?.texture).toMatch(/\/melo-rig\.png\?v=/)
        const [legacy] = compareSources(melo)
        if (legacy.kind !== "legacy") throw new Error("Melo is missing his LPC comparison")
        expect(legacy).toMatchObject({ layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS, casting: LPC_SPELLCASTER_CASTING })
        for (let column = 0; column < 4; column++) {
            for (const key of ["idle", "walking", "attacking1", "attacking2", "casting"]) {
                expect(legacyAnimationFrames(legacy.layout, key, column, legacy.attack, legacy.attacks, legacy.casting), `${key} ${column}`).toBeDefined()
            }
            const casting = legacyAnimationFrames(legacy.layout, "casting", column, legacy.attack, legacy.attacks, legacy.casting)!
            expect(casting).toEqual({
                start: LPC_SPELLCASTER_CASTING.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
                end: LPC_SPELLCASTER_CASTING.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + LPC_SPELLCASTER_CASTING.usedFramesPerRow - 1,
                frameCount: LPC_SPELLCASTER_CASTING.usedFramesPerRow,
                frameRate: lpcSpritesheetFrameRate(LPC_SPELLCASTER_CASTING.usedFramesPerRow),
                impactFrame: undefined,
            })
        }
        expect(pilotsPreviewAsset(creatures)?.pilots?.map((asset) => asset.name)).toContain("melo")
    })

    it("drops only a malformed legacy casting row and keeps the creature and its attack rows", () => {
        const legacy = { path: "spritesheets/characters/melo.png", layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS }
        for (const casting of [{ startingFrame: -1, usedFramesPerRow: 13 }, { startingFrame: 208, usedFramesPerRow: 0 }, { startingFrame: 1.5, usedFramesPerRow: 13 }, "row"]) {
            const parsed = atlasLegacyVisual({ meta: { legacy: { ...legacy, casting } } })
            expect(parsed).toEqual(legacy)
        }
        expect(atlasLegacyVisual({ meta: { legacy: { ...legacy, casting: LPC_SPELLCASTER_CASTING } } })).toEqual({ ...legacy, casting: LPC_SPELLCASTER_CASTING })
        // A layout without the row keeps showing no casting.
        expect(legacyAnimationFrames("lpc", "casting", 0, undefined, LPC_SPELLCASTER_ATTACK_ROWS)).toBeUndefined()
    })

    it("serves the LPC sheet and the separately named Maximus and Dracula atlases from the same preview entry", () => {
        const plugin = assetPreviewManifest()
        const module = plugin.load(plugin.resolveId("virtual:asset-preview-manifest"))!
        const { creatures } = JSON.parse(module.replace("export default ", "")) as { creatures: PreviewAsset[] }
        const byName = new Map(creatures.map((creature) => [creature.name, creature]))
        const asset = (file: string) => expect.stringContaining(`/assets/spritesheets/characters/${file}?v=`)

        for (const name of ["jadis", "maximus", "dracula", "lizwan", "ymir"]) {
            expect(byName.has(`${name}-rig`), name).toBe(false)
            expect(byName.get(name), name).toMatchObject({
                label: `${name} (LPC + atlas)`,
                atlas: { texture: asset(`${name}-rig.png`), json: asset(`${name}-rig.json`) },
                legacy: { path: asset(`${name}.png`), layout: "lpc" },
            })
        }
        for (const name of ["dranho", "iago"]) {
            expect(byName.get(name)).toMatchObject({
                atlas: { texture: asset(`${name}.png`), json: asset(`${name}.json`) },
                legacy: { path: asset(`${name}.svg`), layout: "svg" },
            })
        }
    })

    it("the manifest the plugin serves compares Ymir as one entry (rig atlas + LPC sheet), also in the pilots view", () => {
        const creatures: PreviewAsset[] = assetPreviewManifestCreatures().map((asset: Omit<PreviewAsset, "type">) => ({ ...asset, type: "creature" as const }))
        const named = (name: string) => creatures.filter((asset) => asset.name === name)
        const path = (url: string) => url.split("?")[0]

        expect(named("ymir-rig")).toEqual([])
        expect(named("ymir")).toHaveLength(1)
        const [ymir] = named("ymir")
        expect(path(ymir.atlas!.texture)).toBe("/assets/spritesheets/characters/ymir-rig.png")
        expect(path(ymir.atlas!.json)).toBe("/assets/spritesheets/characters/ymir-rig.json")
        expect(ymir.legacy?.layout).toBe("lpc")
        expect(path(ymir.legacy!.path)).toBe("/assets/spritesheets/characters/ymir.png")
        // `/preview/creature-ymir`: the legacy sheet and the atlas side by side.
        expect(parsePreviewRoute("/preview/creature-ymir")).toMatchObject({ type: "creature", name: "ymir" })
        expect(compareSources(ymir).map((source) => [source.kind, source.label])).toEqual([
            ["legacy", "atual"],
            ["atlas", "novo"],
        ])
        // `/preview/creature-pilotos`: Ymir's atlas next to the other rig atlases, once.
        const pilots = pilotsPreviewAsset(creatures)!
        expect(pilots.pilots!.filter((pilot) => pilot.name === "ymir")).toHaveLength(1)
        expect(compareSources(pilots).filter((source) => source.label === "ymir")).toHaveLength(1)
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
                const frames = legacyAnimationFrames("lpc", action, column, undefined, VANIA_ATTACK_ROWS)!
                expect(frames.start).toBe(VANIA_ATTACK_ROW.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW)
                expect(frames.frameCount).toBe(VANIA_ATTACK_ROW.usedFramesPerRow)
                expect(frames.frameRate).toBe(lpcSpritesheetFrameRate(VANIA_ATTACK_ROW.usedFramesPerRow))
                expect(frames.impactFrame).toBe(VANIA_ATTACK_ROW.impactFrame)
            }
            expect(legacyImpactFrame(action, "lpc", VANIA_ATTACK_ROWS)).toBe(VANIA_ATTACK_ROW.impactFrame)
        }
        expect(legacyAnimationFrames("lpc", "walking", 0, undefined, VANIA_ATTACK_ROWS)).toEqual(legacyAnimationFrames("lpc", "walking", 0))
        expect(legacyAnimationFrames("lpc", "casting", 0, undefined, VANIA_ATTACK_ROWS)).toBeUndefined()
        // An SVG visual never reads an LPC row.
        expect(legacyImpactFrame("attacking1", "svg", VANIA_ATTACK_ROWS)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES.attacking1)
    })

    it("steps both attacks in phase with the legacy row, from the start to the impact on the same click", () => {
        const vania = JSON.parse(readFileSync(join(process.cwd(), "public/assets/spritesheets/characters/vania-rig.json"), "utf8")) as JsonAtlasData & { animations: Record<string, string[]> }
        const atlasImpacts = getJsonAtlasImpactFrames(vania)
        for (const action of ["attacking1", "attacking2"] as const) {
            for (const [column, direction] of ["up", "left", "down", "right"].entries()) {
                const legacyFrames = legacyAnimationFrames("lpc", action, column, undefined, VANIA_ATTACK_ROWS)!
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

    it("lists an LPC character's `-rig` atlas under the creature it names, with the thrust row declared for the legacy side", () => {
        const directory = join(process.cwd(), "public/assets/spritesheets/characters")
        const read = (file: string) => JSON.parse(readFileSync(join(directory, file), "utf8"))
        const vania = groupRigAtlasFiles(readdirSync(directory), read).find((group: { name: string }) => group.name === "vania")
        expect(vania).toEqual({
            name: "vania",
            atlas: { texture: "vania-rig.png", json: "vania-rig.json" },
            legacy: { path: "spritesheets/characters/vania.png", layout: "lpc", attacks: VANIA_ATTACK_ROWS },
        })
        // The same entry reaches the comparison scene: its legacy column plays the thrust row.
        const [legacy] = compareSources({ type: "creature", name: "vania", label: "vania", path: "/vania.png", legacy: { ...vania.legacy, path: "/vania.png" }, atlas: { texture: "/vania-rig.png", json: "/vania-rig.json" } } as PreviewAsset)
        expect(legacy).toMatchObject({ kind: "legacy", layout: "lpc", attacks: VANIA_ATTACK_ROWS })
    })
})

it("joins an LPC character rig atlas under the character name and ignores an unpaired sheet", () => {
    const legacy = { path: "spritesheets/characters/helyna.png", layout: "lpc" }
    const read = (file: string) => file === "helyna-rig.json" ? { meta: { creature: "helyna", legacy } } : undefined
    expect(groupCreatureFiles(["helyna.png"], read)).toEqual([])
    expect(groupCreatureFiles(["helyna.png", "helyna-rig.png", "helyna-rig.json"], read)).toEqual([
        { name: "helyna", atlas: { texture: "helyna-rig.png", json: "helyna-rig.json" }, legacy },
    ])
})
