/** Forward kinematics of the 2D rig. Pure: affine matrices in, matrices and points out. */
import type { BonePose, BonePoseMap, Point, Pose, RigDef, RigDirection, RigView } from "./types.ts"

/** SVG affine matrix `[a, b, c, d, e, f]`: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number]

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

export function multiply(m: Matrix, n: Matrix): Matrix {
    return [
        m[0] * n[0] + m[2] * n[1],
        m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3],
        m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4],
        m[1] * n[4] + m[3] * n[5] + m[5],
    ]
}

export function translate(x: number, y: number): Matrix {
    return [1, 0, 0, 1, x, y]
}

export function rotate(degrees: number): Matrix {
    const radians = (degrees * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    return [cos, sin, -sin, cos, 0, 0]
}

export function scale(sx: number, sy: number): Matrix {
    return [sx, 0, 0, sy, 0, 0]
}

export function apply(m: Matrix, point: Point): Point {
    return { x: m[0] * point.x + m[2] * point.y + m[4], y: m[1] * point.x + m[3] * point.y + m[5] }
}

/** View rendered for a direction and whether the result is mirrored horizontally afterwards. */
export function viewForDirection(direction: RigDirection): { view: RigView; mirrored: boolean } {
    switch (direction) {
        case "up":
            return { view: "back", mirrored: false }
        case "down":
            return { view: "front", mirrored: false }
        case "left":
            return { view: "side", mirrored: false }
        case "right":
            return { view: "side", mirrored: true }
    }
}

/** Horizontal mirror of a frame-space point (the `right` direction from `left`). */
export function mirrorPoint(point: Point, frameSize: number): Point {
    return { x: frameSize - point.x, y: point.y }
}

/** Pose of every bone in one view: `views[view]` is added over `bones` (scales multiply). */
export function resolveBonePoses(pose: Pose, view: RigView): Record<string, Required<BonePose>> {
    const result: Record<string, Required<BonePose>> = {}
    const layers: (BonePoseMap | undefined)[] = [pose.bones, pose.views?.[view]]
    for (const layer of layers) {
        if (!layer) continue
        for (const [bone, change] of Object.entries(layer)) {
            const current = result[bone] ?? { rot: 0, x: 0, y: 0, sx: 1, sy: 1 }
            result[bone] = {
                rot: current.rot + (change.rot ?? 0),
                x: current.x + (change.x ?? 0),
                y: current.y + (change.y ?? 0),
                sx: current.sx * (change.sx ?? 1),
                sy: current.sy * (change.sy ?? 1),
            }
        }
    }
    return result
}

/**
 * World matrix of every bone for a pose in a view:
 * world(bone) = world(parent) · T(joint − parentJoint + offset) · R(rot) · S(sx, sy).
 */
export function solveSkeleton(rig: RigDef, pose: Pose, view: RigView): Map<string, Matrix> {
    const joints = rig.joints[view]
    const poses = resolveBonePoses(pose, view)
    const world = new Map<string, Matrix>()
    for (const name of Object.keys(poses)) {
        if (!rig.bones.some((entry) => entry.name === name)) throw new Error(`Pose references unknown bone "${name}"`)
    }

    for (const bone of rig.bones) {
        const joint = joints[bone.name]
        if (!joint) throw new Error(`Rig "${rig.name}" has no ${view} joint for bone "${bone.name}"`)

        const local = poses[bone.name] ?? { rot: 0, x: 0, y: 0, sx: 1, sy: 1 }
        let parentWorld: Matrix = IDENTITY
        let parentJoint: Point = { x: 0, y: 0 }
        if (bone.parent) {
            const parent = world.get(bone.parent)
            if (!parent) throw new Error(`Bone "${bone.name}" is listed before its parent "${bone.parent}"`)
            parentWorld = parent
            parentJoint = joints[bone.parent]
        }

        const placed = translate(joint.x - parentJoint.x + local.x, joint.y - parentJoint.y + local.y)
        world.set(bone.name, multiply(multiply(multiply(parentWorld, placed), rotate(local.rot)), scale(local.sx, local.sy)))
    }
    return world
}

/** Matrix that moves art authored over the rest pose of `view` along with its bone. */
export function partMatrix(rig: RigDef, world: Map<string, Matrix>, view: RigView, bone: string): Matrix {
    const boneWorld = world.get(bone)
    if (!boneWorld) throw new Error(`Unknown bone "${bone}"`)
    const joint = rig.joints[view][bone]
    return multiply(boneWorld, translate(-joint.x, -joint.y))
}

/** Where the root joint (ground contact) lands for a pose, in frame pixels of a direction. */
export function rootContact(rig: RigDef, pose: Pose, direction: RigDirection): Point {
    const { view, mirrored } = viewForDirection(direction)
    const world = solveSkeleton(rig, pose, view)
    const contact = apply(world.get(rig.rootBone)!, { x: 0, y: 0 })
    return mirrored ? mirrorPoint(contact, rig.frameSize) : contact
}

/** Part ids of a view in draw order (back to front), for the parts a pose shows. */
export function drawList(order: readonly string[], visible: (id: string) => boolean): string[] {
    return order.filter(visible)
}
