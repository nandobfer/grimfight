import type { Direction } from "../Creature"

export type CreatureAnimationAction = "idle" | "walking" | "attacking" | "attacking1" | "attacking2" | "casting"

export type CreatureJsonAtlasAnimationName = `${CreatureAnimationAction}_${Direction}`

export interface JsonAtlasFrameRect {
    x: number
    y: number
    w: number
    h: number
}

export interface JsonAtlasFrameData {
    frame: JsonAtlasFrameRect
    sourceSize?: { w: number; h: number }
    spriteSourceSize?: JsonAtlasFrameRect
    trimmed?: boolean
    rotated?: boolean
}

/**
 * Per-animation playback data written by the offline rig exporter (`pnpm atlas:creatures`).
 * Held poses are already expanded into repeated frame names in `animations`, so every listed
 * frame lasts `1 / frameRate`; `holds` only documents how many ticks each distinct pose lasts.
 */
export interface JsonAtlasClipData {
    frameRate?: number
    /** Phaser frame index (1-based, as in `animationupdate`) on which an attack lands. */
    impactFrame?: number
    holds?: number[]
    direction?: Direction
    mirroredFrom?: Direction
    drawArea?: JsonAtlasFrameRect
}

export interface JsonAtlasData {
    frames: Record<string, JsonAtlasFrameData>
    animations?: Partial<Record<CreatureJsonAtlasAnimationName, string[]>>
    clips?: Partial<Record<CreatureJsonAtlasAnimationName, JsonAtlasClipData>>
    meta?: {
        framerate?: number
        size?: { w: number; h: number }
        frameSize?: { w: number; h: number }
        /** Sprite origin the game uses for this atlas (normalized). */
        origin?: { x: number; y: number }
        /** Ground contact (feet pivot) in source-frame pixels. */
        feet?: { x: number; y: number }
    }
}

export interface ParsedJsonAtlasAnimationName {
    action: CreatureAnimationAction
    direction: Direction
}

const directions: readonly Direction[] = ["left", "up", "down", "right"]
const actions: readonly CreatureAnimationAction[] = ["idle", "walking", "attacking", "attacking1", "attacking2", "casting"]

export function isDirection(value: string): value is Direction {
    return directions.includes(value as Direction)
}

export function isCreatureAnimationAction(value: string): value is CreatureAnimationAction {
    return actions.includes(value as CreatureAnimationAction)
}

export function parseJsonAtlasAnimationName(name: string): ParsedJsonAtlasAnimationName {
    const parts = name.split("_")
    const direction = parts.pop()
    const action = parts.join("_")

    if (!direction || !isDirection(direction)) {
        throw new Error(`Invalid atlas animation direction for "${name}"`)
    }

    if (!isCreatureAnimationAction(action)) {
        throw new Error(`Invalid atlas animation action for "${name}"`)
    }

    return { action, direction }
}

export function getJsonAtlasFrameRate(data: JsonAtlasData, fallbackFrameRate: number): number {
    return data.meta?.framerate && data.meta.framerate > 0 ? data.meta.framerate : fallbackFrameRate
}

/** Playback rate of one atlas animation: its clip rate, else the atlas-wide rate, else `fallbackFrameRate`. */
export function getJsonAtlasClipFrameRate(data: JsonAtlasData, animationName: string, fallbackFrameRate: number): number {
    const clip = data.clips?.[animationName as CreatureJsonAtlasAnimationName]
    if (clip?.frameRate && clip.frameRate > 0) return clip.frameRate
    return getJsonAtlasFrameRate(data, fallbackFrameRate)
}

/**
 * Impact frame per attack action. `Creature` keys impact frames by action (not direction), so
 * every direction of an action must agree; a mismatch is an exporter bug and throws.
 */
export function getJsonAtlasImpactFrames(data: JsonAtlasData): Map<CreatureAnimationAction, number> {
    const impacts = new Map<CreatureAnimationAction, number>()
    for (const [animationName, clip] of Object.entries(data.clips ?? {})) {
        if (!clip?.impactFrame) continue

        const { action } = parseJsonAtlasAnimationName(animationName)
        const frameCount = data.animations?.[animationName as CreatureJsonAtlasAnimationName]?.length ?? 0
        if (!Number.isInteger(clip.impactFrame) || clip.impactFrame < 1 || clip.impactFrame > frameCount) {
            throw new Error(`Atlas animation "${animationName}" has impact frame ${clip.impactFrame} outside its ${frameCount} frames`)
        }

        const known = impacts.get(action)
        if (known !== undefined && known !== clip.impactFrame) {
            throw new Error(`Atlas action "${action}" has different impact frames per direction (${known} and ${clip.impactFrame})`)
        }
        impacts.set(action, clip.impactFrame)
    }
    return impacts
}

export function assertJsonAtlasAnimationFrames(data: JsonAtlasData, animationName: string, frames: readonly string[]): void {
    for (const frame of frames) {
        if (!data.frames[frame]) {
            throw new Error(`Atlas animation "${animationName}" references missing frame "${frame}"`)
        }
    }
}
