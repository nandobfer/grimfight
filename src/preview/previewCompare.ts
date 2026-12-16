/**
 * Side-by-side comparison of a creature's current SVG spritesheet and its rig atlas in /preview
 * (GRI-35). Pure: layout, frame stepping, impact marks, overlay geometry and the small playback
 * controller shared by the React controls and the preview Phaser scene.
 */
import { SVG_SPRITESHEET_IMPACT_FRAMES } from "../game/creature/visual/SvgSpritesheetLayout"

export const PREVIEW_ZOOM_LEVELS = [1, 2, 4] as const
export type PreviewZoom = (typeof PREVIEW_ZOOM_LEVELS)[number]

export const PREVIEW_FRAME_SIZE = 64
/** Sprite origin used by `Creature`, so the preview places both visuals like the game does. */
export const PREVIEW_CREATURE_ORIGIN = { x: 0.5, y: 0.75 } as const

const LABEL_ROW = 22
const COUNTER_ROW = 18
const CELL_PADDING = 12
const SPRITE_GAP = 16
const HEADER_HEIGHT = 56
const ROW_LABEL_WIDTH = 0

export interface CompareLayout {
    zoom: number
    spriteSize: number
    cellWidth: number
    cellHeight: number
    width: number
    height: number
}

export function compareLayout(zoom: number, columns: number, rows: number): CompareLayout {
    const spriteSize = PREVIEW_FRAME_SIZE * zoom
    const cellWidth = spriteSize * 2 + SPRITE_GAP + CELL_PADDING * 2
    const cellHeight = LABEL_ROW + spriteSize + COUNTER_ROW + CELL_PADDING * 2
    return {
        zoom,
        spriteSize,
        cellWidth,
        cellHeight,
        width: ROW_LABEL_WIDTH + columns * cellWidth,
        height: HEADER_HEIGHT + rows * cellHeight,
    }
}

export interface CompareCell {
    /** Cell rectangle (top-left and size). */
    x: number
    y: number
    width: number
    height: number
    labelY: number
    /** Top-left corner of the 64x64 (scaled) frame box of each visual. */
    current: { x: number; y: number }
    atlas: { x: number; y: number }
    counterY: number
}

export function compareCell(layout: CompareLayout, row: number, column: number): CompareCell {
    const x = ROW_LABEL_WIDTH + column * layout.cellWidth
    const y = HEADER_HEIGHT + row * layout.cellHeight
    const frameTop = y + CELL_PADDING + LABEL_ROW
    const left = x + CELL_PADDING
    return {
        x,
        y,
        width: layout.cellWidth,
        height: layout.cellHeight,
        labelY: y + CELL_PADDING + LABEL_ROW / 2 - 2,
        current: { x: left, y: frameTop },
        atlas: { x: left + layout.spriteSize + SPRITE_GAP, y: frameTop },
        counterY: frameTop + layout.spriteSize + COUNTER_ROW / 2 + 2,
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

/** Impact frame (1-based) of the current SVG visual for an action, if it lands an attack. */
export function legacyImpactFrame(action: string): number | undefined {
    return action === "attacking1" || action === "attacking2" ? SVG_SPRITESHEET_IMPACT_FRAMES[action] : undefined
}

export function isImpactFrame(frameNumber: number, impactFrame: number | undefined): boolean {
    return impactFrame !== undefined && frameNumber === impactFrame
}

export function frameCounterLabel(frameNumber: number, frameCount: number, impactFrame: number | undefined): string {
    return `${frameNumber}/${frameCount}${isImpactFrame(frameNumber, impactFrame) ? " impacto" : ""}`
}

export type PreviewCommand = { type: "play" } | { type: "pause" } | { type: "step"; delta: number } | { type: "overlays"; visible: boolean }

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

    setOverlays(visible: boolean): void {
        if (this.overlays === visible) return
        this.overlays = visible
        this.emit({ type: "overlays", visible })
    }

    private emit(command: PreviewCommand): void {
        for (const listener of this.listeners) listener(command)
    }
}
