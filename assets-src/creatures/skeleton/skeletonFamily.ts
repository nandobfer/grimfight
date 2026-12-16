/**
 * Base of the skeleton family (GRI-38): Skeleton, Armored Skeleton, Skeleton Archer, Assassin,
 * Necromancer, Drainer, Pyromancer and Cryomancer share the same LPC body with different gear. This
 * module holds what they share: the rig proportions, the bone parts (`parts/{defs,front,back,side,fx}.svg`),
 * the palette, the posture, the idle, walk and channel poses and the LPC-timed loop clips.
 *
 * A variant composes it: it lists `SKELETON_FAMILY_SOURCES` (relative to its own skin directory via
 * `skeletonFamilySources`), adds its gear parts to `skeletonDrawOrder(view, extras)`, layers its own
 * attack poses over `skeletonPosture`, and uses `armedRig(SKELETON_RIG, hand)` when it holds a weapon.
 * The Skeleton itself is unarmed, so it keeps `SKELETON_RIG` without a `weapon` bone.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, restArms, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { ClipDef, PartDef, Pose, RigView } from "../../../scripts/creature-rig/types.ts"

/** Standard shoulders and hips, slightly long arms; the large skull and broad rib cage come from the parts. */
export const SKELETON_RIG = proportionedHumanoidRig("humanoid-skeleton", {
    headDrop: 0.5,
    headForward: -0.5,
    arm: 1,
})

/** Family part files, relative to `assets-src/creatures/skeleton`. */
export const SKELETON_FAMILY_SOURCES: readonly string[] = ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"]

/** The family sources as seen from another skin directory (a variant in `assets-src/creatures/<name>`). */
export function skeletonFamilySources(fromSkinDir: "skeleton" | "sibling"): string[] {
    return SKELETON_FAMILY_SOURCES.map((source) => (fromSkinDir === "skeleton" ? source : `../skeleton/${source}`))
}

/** Sampled from skeleton.png. */
export const SKELETON_PALETTE = {
    outline: "#1d131e",
    highlight: "#ffffff",
    bone: "#e5e6c7",
    boneMid: "#c4b59f",
    boneDark: "#b19998",
    shade: "#726b7e",
    hollow: "#4d4a5d",
    hollowDark: "#3d3748",
} as const

export const SKELETON_OUTLINE = { color: SKELETON_PALETTE.outline, alphaThreshold: 150 } as const

export const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Bones, shadow and the channel dust of one view (ids `<f|b|s>-<part>`). */
export function skeletonBoneParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-dust`, bone: "fxAura", view, layer: "fx", effect: "dust" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
    ]
}

/**
 * Where a variant's extra parts go in the draw order of a view (each list keeps its own order):
 * - `behind`: behind the body (a cape, a quiver, an effect happening behind it);
 * - `torso`: over the torso, under the head and arms (armor, robe);
 * - `head`: over the skull (helmet, hood);
 * - `front`: in front of everything (weapon in the near hand, strike effects).
 */
export interface SkeletonDrawExtras {
    behind?: readonly string[]
    torso?: readonly string[]
    head?: readonly string[]
    front?: readonly string[]
}

/** Back-to-front draw order of a view: shadow, dust, legs, pelvis, torso, head and arms, plus the extras. */
export function skeletonDrawOrder(view: RigView, extras: SkeletonDrawExtras = {}): string[] {
    const p = VIEW_PREFIX[view]
    const legs = [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
    const armL = [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
    const armR = [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
    const { behind = [], torso = [], head = [], front = [] } = extras
    if (view === "front") {
        return [`${p}-shadow`, ...behind, `${p}-dust`, ...legs, `${p}-pelvis`, `${p}-torso`, ...torso, `${p}-head`, ...head, ...armL, ...armR, ...front]
    }
    if (view === "back") {
        // Facing away: the arms are behind the body's back plane only at the shoulders; the skull is closest.
        return [`${p}-shadow`, ...behind, `${p}-dust`, ...legs, `${p}-pelvis`, `${p}-torso`, ...torso, ...armL, ...armR, `${p}-head`, ...head, ...front]
    }
    return [
        `${p}-shadow`,
        ...behind,
        `${p}-dust`,
        ...armR,
        `${p}-foot-r`,
        `${p}-shin-r`,
        `${p}-thigh-r`,
        `${p}-foot-l`,
        `${p}-shin-l`,
        `${p}-thigh-l`,
        `${p}-pelvis`,
        `${p}-torso`,
        ...torso,
        `${p}-head`,
        ...head,
        ...armL,
        ...front,
    ]
}

// --- Poses -------------------------------------------------------------------------------------

/** Upright, slightly stooped: the skull hangs a little forward of the spine. */
export const skeletonPosture: Pose = {
    views: {
        side: { torso: { rot: -4 }, head: { rot: -3 } },
    },
}

/** Every pose of the family starts from the posture. */
export function skeleton(...layers: Pose[]): Pose {
    return layerPoses(skeletonPosture, ...layers)
}

/** Resting rattle: a small bob of the rib cage and the skull tilting from side to side. */
export function skeletonIdle(phase: -1 | 1): Pose {
    return skeleton({
        bones: { torso: { y: phase > 0 ? 0.6 : 0 } },
        views: {
            front: { ...restArms.front, head: { rot: 2.5 * phase }, upperArmL: { rot: 4 + 2 * phase }, upperArmR: { rot: -4 + 2 * phase } },
            back: { ...restArms.back, head: { rot: -2.5 * phase }, upperArmL: { rot: 4 + 2 * phase }, upperArmR: { rot: -4 + 2 * phase } },
            side: { ...restArms.side, head: { rot: 2 * phase }, upperArmL: { rot: 6 + 2 * phase } },
        },
    })
}

/** Short, dry steps: little hip sway, a stiff bounce and a skull that rattles on every contact. */
export const SKELETON_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 22,
    bob: 0.8,
    lean: -2,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 2.5,
    lift: 1.4,
    glow: 0,
}

export function skeletonWalk(index: number, style: WalkStyle = SKELETON_WALK_STYLE): Pose {
    const rattle = index % 2 === 0 ? 1 : -1
    return skeleton(walkPose(index, WALK_FRAMES, style), {
        views: {
            front: { head: { rot: 1.5 * rattle } },
            back: { head: { rot: -1.5 * rattle } },
            side: { head: { rot: 1.5 * rattle } },
        },
    })
}

/** Channel loop: arms raised, the skull thrown back and bone dust turning around the body. */
export function skeletonCast(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return skeleton({
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.85 + 0.15 * pulse, sy: 0.85 + 0.15 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            front: { ...frontArms(118 + 6 * pulse, 22), head: { y: -0.4 * pulse } },
            back: { ...frontArms(118 + 6 * pulse, 22), head: { y: -0.4 * pulse } },
            side: { ...sideArms(104 + 6 * pulse, 96 + 6 * pulse, 14, 10), torso: { rot: 6 }, head: { rot: 8 } },
        },
        effects: { dust: 0.4 + 0.6 * pulse },
    })
}

/** Idle, walk and channel poses of the family, named as `skeletonLoopClips` plays them. */
export function skeletonLoopPoses(): Record<string, Pose> {
    const poses: Record<string, Pose> = { idle_0: skeletonIdle(-1), idle_1: skeletonIdle(1) }
    for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = skeletonWalk(index)
    for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = skeletonCast(index)
    return poses
}

/**
 * Loop clips with the timing of the LPC sheets the family replaces (`LPC_TIMING_REFERENCE`): idle
 * and walk keep the LPC loop lengths; LPC sheets have no casting row, so the channel keeps the
 * standard SVG loop.
 */
export function skeletonLoopClips(): ClipDef[] {
    return [
        {
            action: "idle",
            frameRate: 6,
            frames: [
                { pose: "idle_0", hold: 2 },
                { pose: "idle_1", hold: 2 },
            ],
        },
        {
            action: "walking",
            frameRate: 10,
            frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })),
        },
        {
            action: "casting",
            frameRate: 8,
            frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
        },
    ]
}
