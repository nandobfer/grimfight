/**
 * Reusable humanoid rig (GRI-35). Joints are frame pixels (64x64) of the rest pose of each view.
 * `front` faces down (toward the camera), `back` faces up, `side` faces left; `right` is rendered
 * by mirroring `side`. Screen-left limbs are `L`: in `side`, `L` is the near limb (in front of
 * the body) and `R` the far one.
 *
 * Perspective is a stylized 3/4 top-down view: the ground contact (`root`) sits on the same pixel
 * as the shadow of the standard SVG creatures, so atlas sprites keep the in-game placement.
 */
import type { BoneDef, Point, RigDef, RigView } from "../../../scripts/creature-rig/types.ts"

export const HUMANOID_FRAME_SIZE = 64
/** Ground contact of the feet, shared by every view (shadow center of the SVG creatures). */
export const HUMANOID_FEET: Point = { x: 32, y: 56 }

export const HUMANOID_BONES: readonly BoneDef[] = [
    { name: "root" },
    { name: "shadow", parent: "root" },
    { name: "fxAura", parent: "root" },
    { name: "pelvis", parent: "root" },
    { name: "thighL", parent: "pelvis" },
    { name: "shinL", parent: "thighL" },
    { name: "footL", parent: "shinL" },
    { name: "thighR", parent: "pelvis" },
    { name: "shinR", parent: "thighR" },
    { name: "footR", parent: "shinR" },
    { name: "torso", parent: "pelvis" },
    { name: "head", parent: "torso" },
    { name: "upperArmL", parent: "torso" },
    { name: "lowerArmL", parent: "upperArmL" },
    { name: "handL", parent: "lowerArmL" },
    { name: "upperArmR", parent: "torso" },
    { name: "lowerArmR", parent: "upperArmR" },
    { name: "handR", parent: "lowerArmR" },
    { name: "fxHand", parent: "torso" },
]

const shared: Record<string, Point> = {
    root: HUMANOID_FEET,
    shadow: HUMANOID_FEET,
    fxAura: { x: 32, y: 32 },
    pelvis: { x: 32, y: 42 },
    torso: { x: 32, y: 41 },
}

const frontJoints: Record<string, Point> = {
    ...shared,
    thighL: { x: 28, y: 44 },
    shinL: { x: 28, y: 50 },
    footL: { x: 28, y: 54 },
    thighR: { x: 36, y: 44 },
    shinR: { x: 36, y: 50 },
    footR: { x: 36, y: 54 },
    head: { x: 32, y: 28 },
    upperArmL: { x: 23, y: 31 },
    lowerArmL: { x: 20.5, y: 37 },
    handL: { x: 19.5, y: 41.5 },
    upperArmR: { x: 41, y: 31 },
    lowerArmR: { x: 43.5, y: 37 },
    handR: { x: 44.5, y: 41.5 },
    /** In front of the chest: toward the camera, so lower on screen. */
    fxHand: { x: 32, y: 45 },
}

/** Back view: same skeleton seen from behind; the focus point is beyond the head. */
const backJoints: Record<string, Point> = {
    ...frontJoints,
    fxHand: { x: 32, y: 17 },
}

const sideJoints: Record<string, Point> = {
    ...shared,
    thighL: { x: 30, y: 44 },
    shinL: { x: 29.5, y: 50 },
    footL: { x: 29, y: 54 },
    thighR: { x: 34, y: 44 },
    shinR: { x: 34, y: 50 },
    footR: { x: 34, y: 54 },
    head: { x: 31.5, y: 28 },
    upperArmL: { x: 30.5, y: 31 },
    lowerArmL: { x: 29.5, y: 37 },
    handL: { x: 29, y: 41.5 },
    upperArmR: { x: 34.5, y: 31 },
    lowerArmR: { x: 35, y: 37 },
    handR: { x: 35, y: 41.5 },
    /** Ahead of the body, on the facing side. */
    fxHand: { x: 20, y: 35 },
}

export const HUMANOID_JOINTS: Readonly<Record<RigView, Readonly<Record<string, Point>>>> = {
    front: frontJoints,
    back: backJoints,
    side: sideJoints,
}

export const HUMANOID_RIG: RigDef = {
    name: "humanoid",
    frameSize: HUMANOID_FRAME_SIZE,
    bones: HUMANOID_BONES,
    joints: HUMANOID_JOINTS,
    rootBone: "root",
}
