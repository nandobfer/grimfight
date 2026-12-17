/**
 * Small winged dragon rig (GRI-59), always in the air. Joints are frame pixels (64x64) of the rest
 * pose of each view, already hovering: `root` and `shadow` stay on the ground contact shared with the
 * humanoid creatures (`HUMANOID_FEET`), and everything else hangs from `hover`, which lifts and bobs the
 * whole body above its shadow.
 *
 * `front` faces down (toward the camera), `back` faces up, `side` faces left; `right` is the mirror of
 * `side`. Screen-left limbs are `L`: in `side`, `L` is the near limb and `R` the far one.
 */
import type { BoneDef, Point, RigDef, RigView } from "../../../scripts/creature-rig/types.ts"
import { HUMANOID_FEET, HUMANOID_FRAME_SIZE } from "./humanoid.ts"

export const DRAGON_BONES: readonly BoneDef[] = [
    { name: "root" },
    { name: "shadow", parent: "root" },
    { name: "fxAura", parent: "root" },
    { name: "hover", parent: "root" },
    { name: "body", parent: "hover" },
    { name: "tail1", parent: "body" },
    { name: "tail2", parent: "tail1" },
    { name: "tail3", parent: "tail2" },
    { name: "legL", parent: "body" },
    { name: "footL", parent: "legL" },
    { name: "legR", parent: "body" },
    { name: "footR", parent: "legR" },
    { name: "wingL", parent: "body" },
    { name: "wingTipL", parent: "wingL" },
    { name: "wingR", parent: "body" },
    { name: "wingTipR", parent: "wingR" },
    { name: "chest", parent: "body" },
    { name: "armL", parent: "chest" },
    { name: "clawL", parent: "armL" },
    { name: "armR", parent: "chest" },
    { name: "clawR", parent: "armR" },
    { name: "neck", parent: "chest" },
    /** Named `head` like the humanoid one: the portrait follows it. */
    { name: "head", parent: "neck" },
    { name: "jaw", parent: "head" },
    /** Where the fire leaves the mouth. */
    { name: "fxMouth", parent: "head" },
]

const ground: Record<string, Point> = {
    root: HUMANOID_FEET,
    shadow: HUMANOID_FEET,
    fxAura: { x: 32, y: 34 },
}

const frontJoints: Record<string, Point> = {
    ...ground,
    hover: { x: 32, y: 37 },
    body: { x: 32, y: 37 },
    tail1: { x: 33, y: 41 },
    tail2: { x: 38, y: 45 },
    tail3: { x: 42, y: 44 },
    legL: { x: 29, y: 42 },
    footL: { x: 29, y: 45.5 },
    legR: { x: 35, y: 42 },
    footR: { x: 35, y: 45.5 },
    wingL: { x: 27, y: 33 },
    wingTipL: { x: 17, y: 25 },
    wingR: { x: 37, y: 33 },
    wingTipR: { x: 47, y: 25 },
    chest: { x: 32, y: 35 },
    armL: { x: 29, y: 38 },
    clawL: { x: 28.6, y: 41.4 },
    armR: { x: 35, y: 38 },
    clawR: { x: 35.4, y: 41.4 },
    neck: { x: 32, y: 32 },
    head: { x: 32, y: 30 },
    jaw: { x: 32, y: 30.6 },
    fxMouth: { x: 32, y: 33.4 },
}

/** Back view: the same skeleton from behind; the fire leaves the mouth beyond the head. */
const backJoints: Record<string, Point> = {
    ...frontJoints,
    fxMouth: { x: 32, y: 17 },
}

const sideJoints: Record<string, Point> = {
    ...ground,
    hover: { x: 33, y: 37 },
    body: { x: 33, y: 37 },
    tail1: { x: 40, y: 38 },
    tail2: { x: 46, y: 39 },
    tail3: { x: 51, y: 37.5 },
    legL: { x: 36, y: 40.5 },
    footL: { x: 37, y: 45 },
    legR: { x: 38.5, y: 40 },
    footR: { x: 39.5, y: 44.5 },
    wingL: { x: 33, y: 32 },
    wingTipL: { x: 40.5, y: 22 },
    wingR: { x: 35, y: 31 },
    wingTipR: { x: 42.5, y: 21 },
    chest: { x: 28.5, y: 36 },
    armL: { x: 28.5, y: 39 },
    clawL: { x: 27.6, y: 42.4 },
    armR: { x: 30.5, y: 39 },
    clawR: { x: 29.6, y: 42.4 },
    neck: { x: 27.5, y: 33.5 },
    head: { x: 25.5, y: 29.5 },
    jaw: { x: 25, y: 29.6 },
    fxMouth: { x: 15.6, y: 29.4 },
}

export const DRAGON_JOINTS: Readonly<Record<RigView, Readonly<Record<string, Point>>>> = {
    front: frontJoints,
    back: backJoints,
    side: sideJoints,
}

export const DRAGON_RIG: RigDef = {
    name: "dragon",
    frameSize: HUMANOID_FRAME_SIZE,
    bones: DRAGON_BONES,
    joints: DRAGON_JOINTS,
    rootBone: "root",
}
