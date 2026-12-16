/** TexturePacker "JSON Hash" atlas plus the rig clip metadata the game reads. Pure. */
import { atlasAnimationName, atlasFrameName, type ExpandedClip } from "./clips.ts"
import type { Point, RigDirection } from "./types.ts"
import type { LpcAttackRow } from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"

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
        /** Visual the atlas replaces: kept for the side-by-side preview and the reversal to the old visual. */
        legacy: AtlasLegacyVisual
    }
}

export interface AtlasLegacyVisual {
    /** Path relative to public/assets. */
    path: string
    layout: "svg" | "lpc"
    /**
     * LPC only: the row both legacy attacks play when the creature does not use the default LPC
     * attacks (Frank lands later on the thrust row). The preview and the inventory read it.
     */
    attackRow?: LpcAttackRow
}

export interface PlacedFrame {
    name: string
    /** Trimmed area inside the source frame. */
    trim: Rect
    /** Top-left corner of the trimmed pixels in the page. */
    at: { x: number; y: number }
}

export interface AtlasClip {
    direction: RigDirection
    mirroredFrom?: RigDirection
    clip: ExpandedClip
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
    legacy: AtlasLegacyVisual
    /** Frame listed first: Phaser's default frame for the texture. */
    initialFrame: string
    frames: readonly PlacedFrame[]
    clips: readonly AtlasClip[]
}

export function buildCreatureAtlasJson(input: AtlasJsonInput): CreatureAtlasJson {
    const ordered = [...input.frames].sort((a, b) => Number(b.name === input.initialFrame) - Number(a.name === input.initialFrame))
    if (ordered[0]?.name !== input.initialFrame) throw new Error(`Initial frame "${input.initialFrame}" was not rendered`)

    const frames: Record<string, CreatureAtlasFrameJson> = {}
    for (const frame of ordered) {
        frames[frame.name] = {
            frame: { x: frame.at.x, y: frame.at.y, w: frame.trim.width, h: frame.trim.height },
            rotated: false,
            trimmed: frame.trim.width !== input.frameSize || frame.trim.height !== input.frameSize,
            spriteSourceSize: { x: frame.trim.x, y: frame.trim.y, w: frame.trim.width, h: frame.trim.height },
            sourceSize: { w: input.frameSize, h: input.frameSize },
        }
    }

    const animations: Record<string, string[]> = {}
    const clips: Record<string, CreatureAtlasClipJson> = {}
    for (const { direction, mirroredFrom, clip } of input.clips) {
        const name = atlasAnimationName(clip.action, direction)
        animations[name] = clip.sequence.map((poseIndex) => atlasFrameName(clip.action, direction, poseIndex))
        clips[name] = {
            frameRate: clip.frameRate,
            ...(clip.impactFrame !== undefined ? { impactFrame: clip.impactFrame } : {}),
            holds: [...clip.holds],
            direction,
            ...(mirroredFrom ? { mirroredFrom } : {}),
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
            legacy: {
                path: input.legacy.path,
                layout: input.legacy.layout,
                ...(input.legacy.attackRow
                    ? {
                          attackRow: {
                              startingFrame: input.legacy.attackRow.startingFrame,
                              usedFramesPerRow: input.legacy.attackRow.usedFramesPerRow,
                              impactFrame: input.legacy.attackRow.impactFrame,
                          },
                      }
                    : {}),
            },
        },
    }
}
