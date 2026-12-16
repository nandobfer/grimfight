/**
 * Data model of the offline 2D creature rig (GRI-35). Pure types, shared by the rig sources in
 * assets-src/creatures/, the exporter (scripts/build-creature-atlases.ts) and the tests.
 * Only erasable TypeScript syntax: Node runs these files directly.
 */

export type RigDirection = "up" | "left" | "down" | "right"

/** Rendered views. `side` faces left; `right` is the pixel mirror of `left`. */
export type RigView = "front" | "back" | "side"

export type RigAction = "idle" | "walking" | "attacking1" | "attacking2" | "casting"

export interface Point {
    x: number
    y: number
}

export interface BoneDef {
    name: string
    parent?: string
}

export interface RigDef {
    name: string
    /** Square source frame size in pixels. */
    frameSize: number
    /** Bones, parents always listed before their children. */
    bones: readonly BoneDef[]
    /** Joint (pivot) of every bone in frame pixels, in the rest pose of each view. */
    joints: Readonly<Record<RigView, Readonly<Record<string, Point>>>>
    /** Bone whose joint is the ground contact (feet pivot). */
    rootBone: string
}

/** Local change of one bone: rotation (degrees, around its joint), offset and scale. */
export interface BonePose {
    rot?: number
    x?: number
    y?: number
    sx?: number
    sy?: number
}

export type BonePoseMap = Readonly<Record<string, BonePose>>

export interface Pose {
    /** Applied in every view. */
    bones?: BonePoseMap
    /** Per-view additions, merged over `bones` (rotations and offsets add, scales multiply). */
    views?: Partial<Readonly<Record<RigView, BonePoseMap>>>
    /** Effect intensities in [0, 1] (aura, hand glow...). Parts bound to an effect fade with it. */
    effects?: Readonly<Record<string, number>>
}

export interface ClipFrame {
    pose: string
    /** Ticks (frames at the clip frame rate) this pose is held. Defaults to 1. */
    hold?: number
    /** Marks the pose on which an attack lands. */
    impact?: boolean
}

export interface ClipDef {
    action: RigAction
    frameRate: number
    frames: readonly ClipFrame[]
}

/** One drawable piece of a skin, authored in frame pixels over the rest pose of its view. */
export interface PartDef {
    /** `id` of the `<g>` in the skin's part sources. */
    id: string
    bone: string
    view: RigView
    /** `body` parts form the silhouette that receives the outline; `fx` and `shadow` do not. */
    layer: "body" | "fx" | "shadow"
    /** Drawn only while this pose effect is > 0, with its intensity as opacity. */
    effect?: string
}

/** Square crop in frame pixels (top-left corner and side). */
export interface PortraitCrop {
    x: number
    y: number
    size: number
}

/**
 * Optional portrait settings of a character skin (GRI-87). Without them the portrait is the first
 * idle pose in the front view, cropped from the top of the silhouette to near the pelvis.
 */
export interface SkinPortraitDef {
    /** Pose name (in the creature's pose library) used instead of the first idle pose. */
    pose?: string
    /** Crop used instead of the computed one. */
    crop?: PortraitCrop
    /** Parts that exist only in the portrait: front view, `head` bone, drawn over everything. */
    parts?: readonly PartDef[]
}

export interface SkinDef {
    name: string
    /** Part source files (SVG with top-level `<g id>`/gradient definitions), relative to the skin directory. */
    sources: readonly string[]
    parts: readonly PartDef[]
    /** Draw order (back to front) of part ids per view. */
    drawOrder: Readonly<Record<RigView, readonly string[]>>
    outline: { color: string; alphaThreshold: number }
    palette: Readonly<Record<string, string>>
    clips: readonly ClipDef[]
    portrait?: SkinPortraitDef
}

export interface PoseLibrary {
    readonly [name: string]: Pose
}
