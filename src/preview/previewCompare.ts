/**
 * Side-by-side comparison of a creature's legacy visual (SVG or LPC spritesheet) and its rig atlas
 * in /preview (GRI-35, GRI-36), and of several rig atlases next to each other (the pilots view).
 * Pure: layout, legacy frame ranges, frame stepping, impact marks, overlay geometry and the small
 * playback controller shared by the React controls and the preview Phaser scenes.
 */
import {
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_IMPACT_FRAMES,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcSpritesheetFrameRate,
    type LpcAttackRows,
    type LpcLoopRow,
} from "../game/creature/visual/LpcSpritesheetLayout"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_IMPACT_FRAMES,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    svgSpritesheetFrameRate,
} from "../game/creature/visual/SvgSpritesheetLayout"
import { isLegacyAttackAction, legacyAttackFrames, type LegacyAttackPreview } from "../game/creature/visual/LegacyAttackSheets"
import { proceduralCreatureAttacking1ImpactFrame, proceduralCreatureAttacking2ImpactFrame } from "../game/creature/visual/ProceduralCreatureLayout"

export const PREVIEW_ZOOM_LEVELS = [1, 2, 4] as const
export type PreviewZoom = (typeof PREVIEW_ZOOM_LEVELS)[number]

export const PREVIEW_FRAME_SIZE = 64
/** Sprite origin used by `Creature`, so the preview places both visuals like the game does. */
export const PREVIEW_CREATURE_ORIGIN = { x: 0.5, y: 0.75 } as const

/** Layout of the visual a rig atlas replaced. */
export type PreviewLegacyLayout = "svg" | "lpc" | "procedural"
export type PreviewLegacyVisual = ({ layout: "procedural"; path?: never } | { layout: "svg" | "lpc"; path: string }) & {
    /** Larger attack sheet of its own the legacy class plays (Arthas, Lalatina: `LegacyAttackSheets`). */
    attack?: LegacyAttackPreview
    /** LPC rows the class plays as its attacks when they are not the default ones (Demonic: the shooting row). */
    attacks?: LpcAttackRows
    /** LPC row the class extracts as its casting loop (the spellcasters: the shoot row); LPC sheets have none by default. */
    casting?: LpcLoopRow
}

/** Frame range of one legacy animation in one direction (rows go up > left > down > right). */
export interface LegacyAnimationFrames {
    /** First and last spritesheet frame index (inclusive). */
    start: number
    end: number
    frameCount: number
    /** Loop rate the game gives that row. */
    frameRate: number
    impactFrame?: number
    attack?: LegacyAttackPreview
}

/**
 * Frames a legacy visual plays for an action and direction column, or `undefined` when the legacy
 * layout has no such animation (LPC sheets have no casting row). `attack` is a larger attack sheet
 * of the class's own; `attacks` are the LPC rows the class plays as its attacks when they are not
 * the default ones (e.g. the shooting row); `casting` is the LPC row the class extracts as its casting
 * loop (the spellcasters), which LPC sheets otherwise do not have.
 */
export function legacyAnimationFrames(
    layout: PreviewLegacyLayout,
    action: string,
    column: number,
    attack?: LegacyAttackPreview,
    attacks?: LpcAttackRows,
    casting?: LpcLoopRow
): LegacyAnimationFrames | undefined {
    if (layout === "procedural") return undefined // separate textures, no sheet row
    if (attack && isLegacyAttackAction(action)) {
        // A sheet with a row per attack (`rows`) shows each attack's own row.
        const frames = legacyAttackFrames(attack, column, action)
        return { ...frames, frameRate: lpcSpritesheetFrameRate(frames.frameCount), attack }
    }
    const perRow = layout === "svg" ? SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW : LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
    const attackRow = layout === "lpc" && attacks && (action === "attacking1" || action === "attacking2") ? attacks[action] : undefined
    const row = attackRow ?? (layout === "lpc" && action === "casting" ? casting : undefined)
    const animations = layout === "svg" ? SVG_SPRITESHEET_ANIMATIONS : LPC_SPRITESHEET_ANIMATIONS
    const animation = row ?? animations.find((entry) => entry.key === action)
    if (!animation) return undefined
    const start = animation.startingFrame + column * perRow
    return {
        start,
        end: start + animation.usedFramesPerRow - 1,
        frameCount: animation.usedFramesPerRow,
        frameRate: layout === "svg" ? svgSpritesheetFrameRate(animation.usedFramesPerRow) : lpcSpritesheetFrameRate(animation.usedFramesPerRow),
        impactFrame: legacyImpactFrame(action, layout, attacks),
    }
}

/** Longest text line that fits one 64 px column at 1x in the 11 px monospace font of the preview. */
export const PREVIEW_COLUMN_CHARACTERS = 9

/**
 * Notice of an action a visual does not have: one word per line inside the empty frame box and a
 * short label in the counter row, so neither crosses into the next column at real scale.
 */
export function missingAnimationNotice(label: string): { box: string; counter: string } {
    return { box: "sem\nanimação", counter: `${label}: —` }
}

export function legacyLayoutLabel(layout: PreviewLegacyLayout): string {
    if (layout === "procedural") return layout
    return layout === "svg" ? "SVG" : "LPC"
}

const LABEL_ROW = 22
const COUNTER_ROW = 18
const REAL_SCALE_COUNTER_ROW = 28
const CELL_PADDING = 12
const SPRITE_GAP = 16
const HEADER_HEIGHT = 56
const ROW_LABEL_WIDTH = 0

function counterRowHeight(zoom: number): number {
    return zoom === 1 ? REAL_SCALE_COUNTER_ROW : COUNTER_ROW
}

export interface CompareLayout {
    zoom: number
    spriteSize: number
    inset: number
    /** Sprites shown in each cell (2 for legacy vs atlas, one per pilot in the pilots view). */
    sprites: number
    cellWidth: number
    cellHeight: number
    width: number
    height: number
}

export function compareLayout(zoom: number, columns: number, rows: number, sprites = 2, drawMargin = 0): CompareLayout {
    const spriteSize = (PREVIEW_FRAME_SIZE + drawMargin * 2) * zoom
    const cellWidth = spriteSize * sprites + SPRITE_GAP * (sprites - 1) + CELL_PADDING * 2
    const cellHeight = LABEL_ROW + spriteSize + counterRowHeight(zoom) + CELL_PADDING * 2
    return {
        zoom,
        spriteSize,
        inset: drawMargin * zoom,
        sprites,
        cellWidth,
        cellHeight,
        width: ROW_LABEL_WIDTH + columns * cellWidth,
        height: HEADER_HEIGHT + rows * cellHeight,
    }
}

/**
 * Largest canvas side the comparison draws on. WebGL clamps `gl.viewport` to the device's
 * MAX_VIEWPORT_DIMS, and 4096 is the smallest value common devices report.
 */
export const PREVIEW_MAX_CANVAS_SIZE = 4096

/**
 * Canvas of the comparison: only the visible part of the grid, never larger than the grid or than
 * `PREVIEW_MAX_CANVAS_SIZE`. The page scrolls over the whole grid and the camera follows it.
 */
export function previewViewportSize(layout: Pick<CompareLayout, "width" | "height">, visible: { width: number; height: number }): { width: number; height: number } {
    const side = (grid: number, shown: number) => Math.max(1, Math.min(grid, Math.floor(shown), PREVIEW_MAX_CANVAS_SIZE))
    return { width: side(layout.width, visible.width), height: side(layout.height, visible.height) }
}

export interface CompareCell {
    /** Cell rectangle (top-left and size). */
    x: number
    y: number
    width: number
    height: number
    labelY: number
    /** Top-left corner of the 64x64 (scaled) frame box of each sprite, left to right. */
    boxes: { x: number; y: number }[]
    /** First and second boxes: the legacy visual and the atlas in the comparison view. */
    current: { x: number; y: number }
    atlas: { x: number; y: number }
    counterY: number
}

export function compareCell(layout: CompareLayout, row: number, column: number): CompareCell {
    const x = ROW_LABEL_WIDTH + column * layout.cellWidth
    const y = HEADER_HEIGHT + row * layout.cellHeight
    const frameTop = y + CELL_PADDING + LABEL_ROW
    const left = x + CELL_PADDING
    const boxes = Array.from({ length: layout.sprites }, (_, index) => ({ x: left + index * (layout.spriteSize + SPRITE_GAP) + layout.inset, y: frameTop + layout.inset }))
    return {
        x,
        y,
        width: layout.cellWidth,
        height: layout.cellHeight,
        labelY: y + CELL_PADDING + LABEL_ROW / 2 - 2,
        boxes,
        current: boxes[0],
        atlas: boxes[Math.min(1, boxes.length - 1)],
        counterY: frameTop + layout.spriteSize + counterRowHeight(layout.zoom) / 2 + 2,
    }
}

/** Sprite position for a frame box: the origin point the game anchors creatures on. */
export function spriteAnchor(box: { x: number; y: number }, zoom: number): { x: number; y: number } {
    return {
        x: box.x + PREVIEW_FRAME_SIZE * PREVIEW_CREATURE_ORIGIN.x * zoom,
        y: box.y + PREVIEW_FRAME_SIZE * PREVIEW_CREATURE_ORIGIN.y * zoom,
    }
}

export interface OverlayGeometry {
    frame: { x: number; y: number; width: number; height: number }
    origin: { x: number; y: number }
    /** Ground line (feet pivot), when known. */
    feetY?: number
    /** Trimmed pixels of the current atlas frame. */
    trim?: { x: number; y: number; width: number; height: number }
}

export function overlayGeometry(
    box: { x: number; y: number },
    zoom: number,
    feet?: { x: number; y: number },
    trim?: { x: number; y: number; w: number; h: number }
): OverlayGeometry {
    const size = PREVIEW_FRAME_SIZE * zoom
    return {
        frame: { x: box.x, y: box.y, width: size, height: size },
        origin: spriteAnchor(box, zoom),
        feetY: feet ? box.y + feet.y * zoom : undefined,
        trim: trim ? { x: box.x + trim.x * zoom, y: box.y + trim.y * zoom, width: trim.w * zoom, height: trim.h * zoom } : undefined,
    }
}

/** Next frame index (0-based) after stepping `delta` frames, wrapping around the animation. */
export function stepFrameIndex(index: number, count: number, delta: number): number {
    if (count <= 0) return 0
    return (((index + delta) % count) + count) % count
}

/** Impact frame (1-based) of the legacy visual for an action, if it lands an attack. */
export function legacyImpactFrame(action: string, layout: PreviewLegacyLayout = "svg", attacks?: LpcAttackRows): number | undefined {
    if (action !== "attacking1" && action !== "attacking2") return undefined
    if (layout === "procedural") return action === "attacking1" ? proceduralCreatureAttacking1ImpactFrame : proceduralCreatureAttacking2ImpactFrame
    if (layout === "lpc" && attacks) return attacks[action].impactFrame
    return layout === "svg" ? SVG_SPRITESHEET_IMPACT_FRAMES[action] : LPC_SPRITESHEET_IMPACT_FRAMES[action]
}

/**
 * Frame rate of a compared animation. Attacks play in the game at `frames × attack speed`, so
 * both visuals preview them at attack speed 1 (one attack per second): the pair stays in the same
 * phase and both impacts show together. Loops keep their own rate (their loop lengths match).
 */
export function previewFrameRate(action: string, frameCount: number, loopFrameRate: number): number {
    return action === "attacking1" || action === "attacking2" ? frameCount : loopFrameRate
}

/** The part of a Phaser `AnimationState` the preview drives. */
export interface SteppableAnimation<F> {
    readonly currentFrame: { index: number } | null
    readonly currentAnim: { frames: readonly F[] } | null
    setCurrentFrame(frame: F): unknown
}

/** Shows the 1-based `frameNumber` (clamped to the animation). Returns the frame shown. */
export function selectAnimationFrame<F>(anims: SteppableAnimation<F>, frameNumber: number): number | undefined {
    const frames = anims.currentAnim?.frames
    if (!frames?.length) return undefined
    const index = Math.min(frames.length, Math.max(1, Math.round(frameNumber))) - 1
    anims.setCurrentFrame(frames[index])
    return index + 1
}

/**
 * Steps `delta` frames with wrap-around by selecting the target frame explicitly (Phaser's
 * `previousFrame` on the first frame of a loop moves forward instead of to the last frame).
 */
export function stepAnimationFrame<F>(anims: SteppableAnimation<F>, delta: number): number | undefined {
    const frames = anims.currentAnim?.frames
    if (!frames?.length) return undefined
    const current = (anims.currentFrame?.index ?? 1) - 1
    return selectAnimationFrame(anims, stepFrameIndex(current, frames.length, delta) + 1)
}

export type PreviewAlignTarget = "start" | "impact"

/** Frame a compared sprite shows when the pair is realigned: the first frame, or its impact frame. */
export function alignedFrameNumber(target: PreviewAlignTarget, impactFrame: number | undefined): number {
    return target === "impact" && impactFrame !== undefined ? impactFrame : 1
}

export function isImpactFrame(frameNumber: number, impactFrame: number | undefined): boolean {
    return impactFrame !== undefined && frameNumber === impactFrame
}

export function frameCounterLabel(frameNumber: number, frameCount: number, impactFrame: number | undefined): string {
    return `${frameNumber}/${frameCount}${isImpactFrame(frameNumber, impactFrame) ? " impacto" : ""}`
}

/** At real scale the source name and the impact counter need separate lines to fit the cell. */
export function compareCounterLabel(label: string, counter: string, zoom: number): string {
    return `${label}${zoom === 1 ? "\n" : " "}${counter}`
}

export type PreviewCommand =
    | { type: "play" }
    | { type: "pause" }
    | { type: "step"; delta: number }
    | { type: "align"; to: PreviewAlignTarget }
    | { type: "overlays"; visible: boolean }

/** Playback state of the comparison, driven by the React controls and read by the Phaser scene. */
export class PreviewPlaybackController {
    playing = true
    overlays = true
    private readonly listeners = new Set<(command: PreviewCommand) => void>()

    subscribe(listener: (command: PreviewCommand) => void): () => void {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
    }

    get listenerCount(): number {
        return this.listeners.size
    }

    setPlaying(playing: boolean): void {
        if (this.playing === playing) return
        this.playing = playing
        this.emit(playing ? { type: "play" } : { type: "pause" })
    }

    /** Steps every animation; stepping always pauses so the frame stays on screen. */
    step(delta: number): void {
        this.setPlaying(false)
        this.emit({ type: "step", delta })
    }

    /** Puts every compared pair on the same frame (start or impact); aligning pauses too. */
    align(to: PreviewAlignTarget): void {
        this.setPlaying(false)
        this.emit({ type: "align", to })
    }

    setOverlays(visible: boolean): void {
        if (this.overlays === visible) return
        this.overlays = visible
        this.emit({ type: "overlays", visible })
    }

    private emit(command: PreviewCommand): void {
        for (const listener of this.listeners) listener(command)
    }
}
