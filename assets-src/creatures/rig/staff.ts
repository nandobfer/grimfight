/**
 * A staff held in one hand (`weapon` bone of `armedRig`), kept at a fixed angle on screen whatever
 * the arm does. Shared by the staff wielders (Megumin, GRI-50; Yue, GRI-72) so the chain math lives
 * in one place.
 */
import { layerPoses } from "./poses.ts"
import type { BonePoseMap, Pose, RigView } from "../../../scripts/creature-rig/types.ts"

const VIEWS: readonly RigView[] = ["front", "back", "side"]

/** Hand holding the staff (the grip of `armedRig`). */
export type StaffHand = "handL" | "handR"

/** Bones from the ground contact to the staff, per hand. */
export const STAFF_CHAINS: Readonly<Record<StaffHand, readonly string[]>> = {
    handL: ["root", "pelvis", "torso", "upperArmL", "lowerArmL", "handL", "weapon"],
    handR: ["root", "pelvis", "torso", "upperArmR", "lowerArmR", "handR", "weapon"],
}

/** Total rotation of a bone chain in one view (shared `bones` plus the view's additions). */
export function chainRotation(pose: Pose, view: RigView, bones: readonly string[]): number {
    return bones.reduce((sum, bone) => sum + (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.[view]?.[bone]?.rot ?? 0), 0)
}

/**
 * Turns the staff so it stands at `tilt` degrees from upright on screen in each view, whatever the
 * arm does (negative leans the top to screen-left: outward in front/back for the `L` hand, forward
 * in the side view).
 */
export function staffAt(pose: Pose, tilt: Readonly<Record<RigView, number>>, hand: StaffHand = "handL"): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of VIEWS) views[view] = { weapon: { rot: tilt[view] - chainRotation(pose, view, STAFF_CHAINS[hand]) } }
    return layerPoses(pose, { views })
}
