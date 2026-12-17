/** TexturePacker "JSON Hash" atlas plus the rig clip metadata the game reads. Pure. */
import type { LpcAttackRows, LpcLoopRow } from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { atlasAnimationName, atlasFrameName, type ExpandedClip } from "./clips.ts"
import type { Point, RigDirection } from "./types.ts"
import type { LegacyAttackPreview } from "../../src/game/creature/visual/LegacyAttackSheets.ts"

export interface Rect {
    x: number
    y: number
    width: number
    height: number
}

export interface CreatureAtlasFrameJson {
    frame: { x: number; y: number; w: number; h: number }
    rotated: false
    trimmed: boolean
    spriteSourceSize: { x: number; y: number; w: number; h: number }
    sourceSize: { w: number; h: number }
}

export interface CreatureAtlasClipJson {
    frameRate: number
    impactFrame?: number
    holds: number[]
    direction: RigDirection
    mirroredFrom?: RigDirection
    /**
     * Area (source-frame pixels) the frames of an overflowing action may paint, larger than the
     * frame: trimmed frames then start at negative `spriteSourceSize` offsets. Absent = the frame.
     */
    drawArea?: { x: number; y: number; w: number; h: number }
}

export interface CreatureAtlasJson {
    frames: Record<string, CreatureAtlasFrameJson>
    animations: Record<string, string[]>
    clips: Record<string, CreatureAtlasClipJson>
    meta: {
        app: string
        image: string
        format: "RGBA8888"
        size: { w: number; h: number }
        scale: "1"
        frameSize: { w: number; h: number }
        origin: Point
        feet: Point
        supersample: number
        source: string
        uniqueFrames: number
        /** Creature (texture key) the atlas belongs to. */
        creature: string
        formOf?: string
        /** Visual the atlas replaces: kept for the side-by-side preview and the reversal to the old visual. */
        legacy: AtlasLegacyVisual
    }
}

export interface AtlasLegacyVisual {
    /** Path relative to public/assets. */
    path: string
    layout: "svg" | "lpc"
    /** Larger attack sheet the legacy class plays instead of the layout's attack rows (`LegacyAttackSheets`). */
    attack?: LegacyAttackPreview
    /** LPC rows the class plays as its attacks, when they are not the default thrust and slash rows. */
    attacks?: LpcAttackRows
    /** LPC row the class extracts as its casting loop (the spellcasters: the shoot row), shown by the preview. */
    casting?: LpcLoopRow
}

export interface PlacedFrame {
    name: string
    /** Trimmed area in source-frame pixels (negative offsets when an overflowing frame paints past the frame). */
    trim: Rect
    /** Top-left corner of the trimmed pixels in the page. */
    at: { x: number; y: number }
}

export interface AtlasClip {
    direction: RigDirection
    mirroredFrom?: RigDirection
    clip: ExpandedClip
    /** Pixels the action may paint past the frame on every side (0 or absent = none). */
    drawMargin?: number
}

export interface AtlasJsonInput {
    app: string
    image: string
    pageSize: { width: number; height: number }
    frameSize: number
    origin: Point
    feet: Point
    supersample: number
    source: string
    uniqueFrames: number
    creature: string
    formOf?: string
    legacy: AtlasLegacyVisual
    /** Frame listed first: Phaser's default frame for the texture. */
    initialFrame: string
    frames: readonly PlacedFrame[]
    clips: readonly AtlasClip[]
}

function legacyAttackRowsJson(attacks: LpcAttackRows): LpcAttackRows {
    const row = ({ startingFrame, usedFramesPerRow, impactFrame }: LpcAttackRows["attacking1"]) => ({ startingFrame, usedFramesPerRow, impactFrame })
    return { attacking1: row(attacks.attacking1), attacking2: row(attacks.attacking2) }
}

export function buildCreatureAtlasJson(input: AtlasJsonInput): CreatureAtlasJson {
    const ordered = [...input.frames].sort((a, b) => Number(b.name === input.initialFrame) - Number(a.name === input.initialFrame))
    if (ordered[0]?.name !== input.initialFrame) throw new Error(`Initial frame "${input.initialFrame}" was not rendered`)

    const frames: Record<string, CreatureAtlasFrameJson> = {}
    for (const frame of ordered) {
        frames[frame.name] = {
            frame: { x: frame.at.x, y: frame.at.y, w: frame.trim.width, h: frame.trim.height },
            rotated: false,
            trimmed: frame.trim.x !== 0 || frame.trim.y !== 0 || frame.trim.width !== input.frameSize || frame.trim.height !== input.frameSize,
            spriteSourceSize: { x: frame.trim.x, y: frame.trim.y, w: frame.trim.width, h: frame.trim.height },
            sourceSize: { w: input.frameSize, h: input.frameSize },
        }
    }

    const animations: Record<string, string[]> = {}
    const clips: Record<string, CreatureAtlasClipJson> = {}
    for (const { direction, mirroredFrom, clip, drawMargin } of input.clips) {
        const name = atlasAnimationName(clip.action, direction)
        animations[name] = clip.sequence.map((poseIndex) => atlasFrameName(clip.action, direction, poseIndex))
        clips[name] = {
            frameRate: clip.frameRate,
            ...(clip.impactFrame !== undefined ? { impactFrame: clip.impactFrame } : {}),
            holds: [...clip.holds],
            direction,
            ...(mirroredFrom ? { mirroredFrom } : {}),
            ...(drawMargin ? { drawArea: { x: -drawMargin, y: -drawMargin, w: input.frameSize + drawMargin * 2, h: input.frameSize + drawMargin * 2 } } : {}),
        }
    }

    return {
        frames,
        animations,
        clips,
        meta: {
            app: input.app,
            image: input.image,
            format: "RGBA8888",
            size: { w: input.pageSize.width, h: input.pageSize.height },
            scale: "1",
            frameSize: { w: input.frameSize, h: input.frameSize },
            origin: input.origin,
            feet: input.feet,
            supersample: input.supersample,
            source: input.source,
            uniqueFrames: input.uniqueFrames,
            creature: input.creature,
            ...(input.formOf ? { formOf: input.formOf } : {}),
            legacy: {
                path: input.legacy.path,
                layout: input.legacy.layout,
                ...(input.legacy.attack ? { attack: { ...input.legacy.attack } } : {}),
                ...(input.legacy.attacks ? { attacks: legacyAttackRowsJson(input.legacy.attacks) } : {}),
                ...(input.legacy.casting ? { casting: { startingFrame: input.legacy.casting.startingFrame, usedFramesPerRow: input.legacy.casting.usedFramesPerRow } } : {}),
            },
        },
    }
}
