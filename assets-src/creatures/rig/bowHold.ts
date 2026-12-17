/**
 * Arm and weapon handling shared by the archers (GRI-61 Reno, GRI-75 Robilton): a two-bone reach that
 * puts a hand on a frame point, and a turn that gives a weapon bone a world angle whatever the arm
 * does. Extracted from `reno.skin.ts` without changing the order of the operations, so Reno's atlas and
 * portrait stay identical (`pnpm atlas:creatures --check`).
 */
import { apply, resolveBonePoses, solveSkeleton, type Matrix } from "../../../scripts/creature-rig/skeleton.ts"
import type { Point, Pose, RigDef, RigView } from "../../../scripts/creature-rig/types.ts"
import { layerPoses } from "./poses.ts"

const degrees = (radians: number) => (radians * 180) / Math.PI
export const matrixAngle = (matrix: Matrix) => degrees(Math.atan2(matrix[1], matrix[0]))
const origin = (matrix: Matrix | undefined): Point => apply(matrix!, { x: 0, y: 0 })
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const length = (point: Point) => Math.hypot(point.x, point.y)

export const ARM_CHAINS = { L: ["upperArmL", "lowerArmL", "handL"], R: ["upperArmR", "lowerArmR", "handR"] } as const
export type ArmSide = keyof typeof ARM_CHAINS

/** Absolute rotation of one bone in one view: adds what the pose is missing to reach `rot`. */
export function setBoneRotation(pose: Pose, view: RigView, bone: string, rot: number): Pose {
    const current = resolveBonePoses(pose, view)[bone]?.rot ?? 0
    return layerPoses(pose, { views: { [view]: { [bone]: { rot: rot - current } } } })
}

/**
 * Two-bone reach: turns the upper and lower arm so the hand joint lands on `target` (or as close as
 * the arm allows), elbow bent downward. Rotations are set absolutely, whatever the pose had.
 */
export function reachArm(rig: RigDef, pose: Pose, view: RigView, side: ArmSide, target: Point): Pose {
    const [upper, lower, hand] = ARM_CHAINS[side]
    const joints = rig.joints[view]
    const world = solveSkeleton(rig, pose, view)
    const parentAngle = matrixAngle(world.get("torso")!)
    const shoulder = origin(world.get(upper))
    const upperRest = sub(joints[lower], joints[upper])
    const lowerRest = sub(joints[hand], joints[lower])
    const l1 = length(upperRest)
    const l2 = length(lowerRest)
    const toTarget = sub(target, shoulder)
    const distance = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, length(toTarget)))
    const towards = Math.atan2(toTarget.y, toTarget.x)
    const bend = Math.acos((l1 * l1 + distance * distance - l2 * l2) / (2 * l1 * distance))
    const elbows = [towards + bend, towards - bend].map((angle) => ({ angle, elbow: { x: shoulder.x + l1 * Math.cos(angle), y: shoulder.y + l1 * Math.sin(angle) } }))
    const { angle: upperAngle, elbow } = elbows[0].elbow.y >= elbows[1].elbow.y ? elbows[0] : elbows[1]
    const handPoint = { x: shoulder.x + distance * Math.cos(towards), y: shoulder.y + distance * Math.sin(towards) }
    const lowerAngle = Math.atan2(handPoint.y - elbow.y, handPoint.x - elbow.x)
    const restUpper = Math.atan2(upperRest.y, upperRest.x)
    const restLower = Math.atan2(lowerRest.y, lowerRest.x)
    const upperRot = degrees(upperAngle - restUpper) - parentAngle
    const lowerRot = degrees(lowerAngle - restLower) - degrees(upperAngle - restUpper)
    return setBoneRotation(setBoneRotation(pose, view, upper, upperRot), view, lower, lowerRot)
}

/** Turns a weapon bone held by `hand` to a world angle (positive is clockwise), whatever the arm does. */
export function aimWeapon(rig: RigDef, pose: Pose, view: RigView, weapon: string, hand: string, angle: number): Pose {
    const handAngle = matrixAngle(solveSkeleton(rig, setBoneRotation(pose, view, weapon, 0), view).get(hand)!)
    return setBoneRotation(pose, view, weapon, angle - handAngle)
}
