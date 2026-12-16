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

/**
 * Body proportions of a humanoid variant (frame pixels added to the rest joints). Every value
 * defaults to 0, which reproduces `HUMANOID_JOINTS`. Ground contact, pelvis and torso never move,
 * so the feet pivot stays on `HUMANOID_FEET` in every view.
 */
export interface HumanoidProportions {
    /** Extra shoulder half-width: arms move outward in the front and back views. */
    shoulder?: number
    /** Shoulder height: positive lowers the shoulders (a hunched build). */
    shoulderDrop?: number
    /** Extra hip half-width: legs move outward in the front and back views. */
    hip?: number
    /** Head height: positive lowers the head. */
    headDrop?: number
    /** Side view: negative pushes the head forward (the side view faces left). */
    headForward?: number
    /** Extra arm length: elbows drop by half of it, hands by all of it. */
    arm?: number
}

const ARM_BONES = { L: ["upperArmL", "lowerArmL", "handL"], R: ["upperArmR", "lowerArmR", "handR"] } as const
const LEG_BONES = { L: ["thighL", "shinL", "footL"], R: ["thighR", "shinR", "footR"] } as const

function shift(joints: Record<string, Point>, bone: string, dx: number, dy: number): void {
    const joint = joints[bone]
    joints[bone] = { x: joint.x + dx, y: joint.y + dy }
}

function proportionedView(base: Readonly<Record<string, Point>>, view: RigView, proportions: HumanoidProportions): Record<string, Point> {
    const joints: Record<string, Point> = { ...base }
    const spread = view === "side" ? 0 : 1
    const shoulder = (proportions.shoulder ?? 0) * spread
    const hip = (proportions.hip ?? 0) * spread
    const drop = proportions.shoulderDrop ?? 0
    const arm = proportions.arm ?? 0

    for (const [side, sign] of [["L", -1], ["R", 1]] as const) {
        const [upper, lower, hand] = ARM_BONES[side]
        shift(joints, upper, sign * shoulder, drop)
        shift(joints, lower, sign * shoulder, drop + arm / 2)
        shift(joints, hand, sign * shoulder, drop + arm)
        for (const bone of LEG_BONES[side]) shift(joints, bone, sign * hip, 0)
    }
    shift(joints, "head", view === "side" ? (proportions.headForward ?? 0) : 0, proportions.headDrop ?? 0)
    return joints
}

/** A humanoid rig with other proportions; the bones (and so every generic pose) stay the same. */
export function proportionedHumanoidRig(name: string, proportions: HumanoidProportions): RigDef {
    return {
        name,
        frameSize: HUMANOID_FRAME_SIZE,
        bones: HUMANOID_BONES,
        joints: {
            front: proportionedView(HUMANOID_JOINTS.front, "front", proportions),
            back: proportionedView(HUMANOID_JOINTS.back, "back", proportions),
            side: proportionedView(HUMANOID_JOINTS.side, "side", proportions),
        },
        rootBone: "root",
    }
}

/**
 * The same rig with a `weapon` bone held in a hand. Its joint is the grip (the hand joint), so a
 * weapon drawn over the rest pose follows the arm and can still be turned on its own (wrist).
 * A separate rig: creatures without a weapon keep their exact skeleton.
 */
export function armedRig(rig: RigDef, hand: "handL" | "handR" = "handL"): RigDef {
    const withGrip = (view: RigView) => ({ ...rig.joints[view], weapon: rig.joints[view][hand] })
    return {
        ...rig,
        name: `${rig.name}-armed`,
        bones: [...rig.bones, { name: "weapon", parent: hand }],
        joints: { front: withGrip("front"), back: withGrip("back"), side: withGrip("side") },
    }
}

/** Roots of a pair of wings per view (frame pixels of the rest pose): the shoulder blades. */
export type WingRoots = Readonly<Record<RigView, { wingL: Point; wingR: Point }>>

/**
 * Shoulder blades of the humanoid rig: either side of the spine in the front and back views, and
 * behind the shoulders in the side view (it faces left, so the back is on the right; `L` is the near
 * wing, `R` the far one).
 */
export const HUMANOID_WING_ROOTS: WingRoots = {
    front: { wingL: { x: 29, y: 32 }, wingR: { x: 35, y: 32 } },
    back: { wingL: { x: 29, y: 32 }, wingR: { x: 35, y: 32 } },
    side: { wingL: { x: 35, y: 32 }, wingR: { x: 36.5, y: 31 } },
}

/**
 * The same rig with a pair of wings (`wingL`, `wingR`) on the torso. They follow the body and flap
 * on their own (rotation and scale around the shoulder blades). A separate rig, like `armedRig`:
 * creatures without wings keep their exact skeleton.
 */
export function wingedRig(rig: RigDef, roots: WingRoots = HUMANOID_WING_ROOTS): RigDef {
    const withWings = (view: RigView) => ({ ...rig.joints[view], ...roots[view] })
    return {
        ...rig,
        name: `${rig.name}-winged`,
        bones: [...rig.bones, { name: "wingL", parent: "torso" }, { name: "wingR", parent: "torso" }],
        joints: { front: withWings("front"), back: withWings("back"), side: withWings("side") },
    }
}
