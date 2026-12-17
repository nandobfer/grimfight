/**
 * Reusable quadruped rig (GRI-56): four legs, a spine in two halves, neck, head with a jaw and a
 * tail. Joints are frame pixels (64x64) of the rest pose of each view, in the same stylized 3/4
 * top-down perspective as the humanoid rig, and the ground contact (`root`) sits on the same pixel
 * as every other creature (`QUADRUPED_FEET` = `HUMANOID_FEET`), so the animals stand on the same
 * shadow line as the creature they replace.
 *
 * - `side` faces left (`right` is its mirror). `L` legs are the near ones, `R` the far ones.
 * - `front` faces down (toward the camera): the head and front legs are near, so lower on screen;
 *   the hind legs are far, higher and mostly hidden behind the body.
 * - `back` faces up: the rump, tail and hind legs are near; the head is far, above the back.
 *
 * In the side view the spine pivots at `hips` (rear) and `chest` (middle): a positive chest
 * rotation lifts the front half (rearing), a positive leg rotation swings the paw forward.
 */
import type { BoneDef, Point, RigDef, RigView } from "../../../scripts/creature-rig/types.ts"
import { HUMANOID_FEET, HUMANOID_FRAME_SIZE } from "./humanoid.ts"

export const QUADRUPED_FRAME_SIZE = HUMANOID_FRAME_SIZE
/** Ground contact of the paws, shared by every view (the shadow center of every creature). */
export const QUADRUPED_FEET: Point = HUMANOID_FEET

export const QUADRUPED_BONES: readonly BoneDef[] = [
    { name: "root" },
    { name: "shadow", parent: "root" },
    { name: "fxAura", parent: "root" },
    { name: "hips", parent: "root" },
    { name: "hindUpperL", parent: "hips" },
    { name: "hindLowerL", parent: "hindUpperL" },
    { name: "hindPawL", parent: "hindLowerL" },
    { name: "hindUpperR", parent: "hips" },
    { name: "hindLowerR", parent: "hindUpperR" },
    { name: "hindPawR", parent: "hindLowerR" },
    { name: "tail", parent: "hips" },
    { name: "tailTip", parent: "tail" },
    { name: "chest", parent: "hips" },
    { name: "frontUpperL", parent: "chest" },
    { name: "frontLowerL", parent: "frontUpperL" },
    { name: "frontPawL", parent: "frontLowerL" },
    { name: "frontUpperR", parent: "chest" },
    { name: "frontLowerR", parent: "frontUpperR" },
    { name: "frontPawR", parent: "frontLowerR" },
    { name: "neck", parent: "chest" },
    { name: "head", parent: "neck" },
    { name: "jaw", parent: "head" },
    { name: "fxHand", parent: "chest" },
]

const shared: Record<string, Point> = {
    root: QUADRUPED_FEET,
    shadow: QUADRUPED_FEET,
    fxAura: { x: 32, y: 40 },
}

const sideJoints: Record<string, Point> = {
    ...shared,
    hips: { x: 38, y: 42 },
    chest: { x: 31, y: 42 },
    neck: { x: 24, y: 40 },
    head: { x: 21, y: 38 },
    jaw: { x: 18.5, y: 40.5 },
    tail: { x: 44, y: 39 },
    tailTip: { x: 47, y: 42 },
    frontUpperL: { x: 25, y: 44 },
    frontLowerL: { x: 25, y: 49.5 },
    frontPawL: { x: 25, y: 54 },
    frontUpperR: { x: 28, y: 44 },
    frontLowerR: { x: 28, y: 49.5 },
    frontPawR: { x: 28, y: 54 },
    hindUpperL: { x: 39, y: 44 },
    hindLowerL: { x: 40, y: 49.5 },
    hindPawL: { x: 39, y: 54 },
    hindUpperR: { x: 36, y: 44 },
    hindLowerR: { x: 37, y: 49.5 },
    hindPawR: { x: 36, y: 54 },
    /** Ahead of the muzzle, where claws and bites land. */
    fxHand: { x: 13, y: 43 },
}

const frontJoints: Record<string, Point> = {
    ...shared,
    hips: { x: 32, y: 39 },
    chest: { x: 32, y: 42 },
    neck: { x: 32, y: 41 },
    head: { x: 32, y: 41 },
    jaw: { x: 32, y: 45 },
    tail: { x: 32, y: 36 },
    tailTip: { x: 32, y: 33 },
    frontUpperL: { x: 27, y: 45 },
    frontLowerL: { x: 27, y: 50 },
    frontPawL: { x: 27, y: 54 },
    frontUpperR: { x: 37, y: 45 },
    frontLowerR: { x: 37, y: 50 },
    frontPawR: { x: 37, y: 54 },
    hindUpperL: { x: 25.5, y: 42 },
    hindLowerL: { x: 25.5, y: 46 },
    hindPawL: { x: 25.5, y: 49.5 },
    hindUpperR: { x: 38.5, y: 42 },
    hindLowerR: { x: 38.5, y: 46 },
    hindPawR: { x: 38.5, y: 49.5 },
    /** In front of the muzzle: toward the camera, so lower on screen. */
    fxHand: { x: 32, y: 50 },
}

const backJoints: Record<string, Point> = {
    ...shared,
    hips: { x: 32, y: 43 },
    chest: { x: 32, y: 40 },
    neck: { x: 32, y: 35 },
    head: { x: 32, y: 33 },
    jaw: { x: 32, y: 31 },
    tail: { x: 32, y: 39 },
    tailTip: { x: 32, y: 44 },
    hindUpperL: { x: 27, y: 45 },
    hindLowerL: { x: 27, y: 50 },
    hindPawL: { x: 27, y: 54 },
    hindUpperR: { x: 37, y: 45 },
    hindLowerR: { x: 37, y: 50 },
    hindPawR: { x: 37, y: 54 },
    frontUpperL: { x: 25.5, y: 41 },
    frontLowerL: { x: 25.5, y: 45 },
    frontPawL: { x: 25.5, y: 48.5 },
    frontUpperR: { x: 38.5, y: 41 },
    frontLowerR: { x: 38.5, y: 45 },
    frontPawR: { x: 38.5, y: 48.5 },
    /** Beyond the head: away from the camera, so higher on screen. */
    fxHand: { x: 32, y: 22 },
}

export const QUADRUPED_JOINTS: Readonly<Record<RigView, Readonly<Record<string, Point>>>> = {
    front: frontJoints,
    back: backJoints,
    side: sideJoints,
}

export const QUADRUPED_RIG: RigDef = {
    name: "quadruped",
    frameSize: QUADRUPED_FRAME_SIZE,
    bones: QUADRUPED_BONES,
    joints: QUADRUPED_JOINTS,
    rootBone: "root",
}

/**
 * Body proportions of a quadruped variant (frame pixels added to the rest joints). Every value
 * defaults to 0, which reproduces `QUADRUPED_JOINTS`. Ground contact and paws never move, so the
 * feet pivot stays on `QUADRUPED_FEET` in every view.
 */
export interface QuadrupedProportions {
    /** Side view: extra body length, split between the front half (forward) and the rear half (back). */
    length?: number
    /** Extra height of the body: the spine, neck, head, tail and the top of every leg rise; paws stay down. */
    height?: number
    /** Side view: extra neck reach, the head and jaw move forward. */
    neck?: number
    /** Front and back views: extra half-width between the left and right legs. */
    width?: number
}

const FRONT_HALF = ["chest", "neck", "head", "jaw", "fxHand", "frontUpperL", "frontLowerL", "frontPawL", "frontUpperR", "frontLowerR", "frontPawR"]
const REAR_HALF = ["hips", "tail", "tailTip", "hindUpperL", "hindLowerL", "hindPawL", "hindUpperR", "hindLowerR", "hindPawR"]
const RAISED = ["hips", "chest", "neck", "head", "jaw", "tail", "tailTip", "fxHand", "frontUpperL", "frontUpperR", "hindUpperL", "hindUpperR"]
const KNEES = ["frontLowerL", "frontLowerR", "hindLowerL", "hindLowerR"]
const LEFT = ["frontUpperL", "frontLowerL", "frontPawL", "hindUpperL", "hindLowerL", "hindPawL"]
const RIGHT = ["frontUpperR", "frontLowerR", "frontPawR", "hindUpperR", "hindLowerR", "hindPawR"]

function shift(joints: Record<string, Point>, bones: readonly string[], dx: number, dy: number): void {
    for (const bone of bones) {
        const joint = joints[bone]
        joints[bone] = { x: joint.x + dx, y: joint.y + dy }
    }
}

function proportionedView(base: Readonly<Record<string, Point>>, view: RigView, proportions: QuadrupedProportions): Record<string, Point> {
    const joints: Record<string, Point> = { ...base }
    const height = proportions.height ?? 0
    shift(joints, RAISED, 0, -height)
    shift(joints, KNEES, 0, -height / 2)
    if (view === "side") {
        const length = proportions.length ?? 0
        shift(joints, FRONT_HALF, -length / 2, 0)
        shift(joints, REAR_HALF, length / 2, 0)
        shift(joints, ["head", "jaw"], -(proportions.neck ?? 0), -(proportions.neck ?? 0) * 0.3)
    } else {
        const width = proportions.width ?? 0
        shift(joints, LEFT, -width, 0)
        shift(joints, RIGHT, width, 0)
    }
    return joints
}

/** A quadruped rig with other proportions; the bones (and so every generic pose) stay the same. */
export function proportionedQuadrupedRig(name: string, proportions: QuadrupedProportions): RigDef {
    return {
        name,
        frameSize: QUADRUPED_FRAME_SIZE,
        bones: QUADRUPED_BONES,
        joints: {
            front: proportionedView(QUADRUPED_JOINTS.front, "front", proportions),
            back: proportionedView(QUADRUPED_JOINTS.back, "back", proportions),
            side: proportionedView(QUADRUPED_JOINTS.side, "side", proportions),
        },
        rootBone: "root",
    }
}
