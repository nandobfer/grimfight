import type { PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import { armedRig, HUMANOID_FEET } from "../rig/humanoid.ts"
import { layerPoses, plantFeet, WALK_FRAMES } from "../rig/poses.ts"
import { SKELETON_CLIPS } from "../skeleton/skeleton.skin.ts"
import {
    SKELETON_OUTLINE, SKELETON_PALETTE, SKELETON_RIG, SKELETON_WALK_STYLE, VIEW_PREFIX,
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopPoses, skeletonWalk,
} from "../skeleton/skeletonFamily.ts"

export const ASSASSIN_RIG = armedRig(SKELETON_RIG, "handR")
const views: RigView[] = ["front", "back", "side"]

function parts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        ...skeletonBoneParts(view),
        { id: `${p}-coat`, view, bone: "torso", layer: "body" },
        { id: `${p}-hood`, view, bone: "head", layer: "body" },
        { id: `${p}-boot-l`, view, bone: "footL", layer: "body" },
        { id: `${p}-boot-r`, view, bone: "footR", layer: "body" },
        { id: `${p}-blade`, view, bone: "weapon", layer: "body" },
        { id: `${p}-cut`, view, bone: "weapon", layer: "fx", effect: "cut" },
        { id: `${p}-flash`, view, bone: "weapon", layer: "fx", effect: "flash" },
    ]
}

function order(view: RigView) {
    const p = VIEW_PREFIX[view]
    const knife = [`${p}-cut`, `${p}-blade`, `${p}-flash`]
    return skeletonDrawOrder(view, {
        torso: [`${p}-boot-r`, `${p}-boot-l`, `${p}-coat`],
        front: [`${p}-hood`, ...(view === "front" ? knife : [])],
        behind: view === "front" ? [] : knife,
    })
}

const poses = skeletonLoopPoses()
const stride = { ...SKELETON_WALK_STYLE, stride: 20, knee: 30, lean: -7, bob: .45, armSwing: 11 }
// The boot extends four pixels behind the ankle. Follow the lowest sole corner
// through the hip/knee chain, keeping the other leg's swing intact.
function ground(pose: Pose): Pose {
    const corrections: Partial<Record<RigView, { pelvis: { y: number } }>> = {}
    for (const view of views) {
        const world = solveSkeleton(ASSASSIN_RIG, pose, view)
        const bottom = Math.max(...["footL", "footR"].flatMap(foot =>
            [view === "side" ? -5 : -4, 3].map(x => apply(world.get(foot)!, { x, y: 2 }).y)))
        corrections[view] = { pelvis: { y: Math.min(0, HUMANOID_FEET.y - bottom) } }
    }
    return layerPoses(pose, { views: corrections })
}
for (let i = 0; i < WALK_FRAMES; i++) poses[`walk_${i}`] = ground(plantFeet(skeletonWalk(i, stride)))
for (const [name, pose] of Object.entries(poses)) {
    if (name.startsWith("cast")) continue
    poses[name] = layerPoses(pose, { views: {
        front: { lowerArmR: { rot: 10 }, weapon: { rot: 32 } },
        back: { lowerArmR: { rot: -15 }, weapon: { rot: -35 } },
        side: { torso: { rot: -5 }, lowerArmR: { rot: 63 }, weapon: { rot: 30 }, lowerArmL: { rot: -8 } },
    } })
}

// Absolute blade angles (down = 0). Counter-rotate the wrist so the point leads the lunge.
function strike(shift: number, lean: number, arm: number, elbow: number, aim: number, frontArm: number, frontAim: number, effects: Pose["effects"] = {}): Pose {
    const forward = shift < 0
    return plantFeet(skeleton({
        views: {
            front: { torso: { rot: shift }, upperArmR: { rot: frontArm }, lowerArmR: { rot: 14 },
                weapon: { rot: frontAim - frontArm - 14 - shift, sy: effects.flash ? .8 : 1 }, upperArmL: { rot: -frontArm / 2 } },
            back: { upperArmR: { rot: -Math.abs(frontArm) - 15 }, lowerArmR: { rot: -8 },
                weapon: { rot: Math.abs(frontArm) + 23 - (forward ? 157 : 25), sy: .8 } },
            side: {
                pelvis: { x: shift }, thighL: { rot: forward ? 22 : 6 }, shinL: { rot: -6 },
                thighR: { rot: forward ? -18 : -9 }, torso: { rot: lean }, head: { rot: -lean / 2 },
                upperArmR: { rot: arm }, lowerArmR: { rot: elbow }, weapon: { rot: aim - arm - elbow - lean + 4 },
                upperArmL: { rot: forward ? -28 : 18 }, lowerArmL: { rot: 24 },
            },
        }, effects,
    }))
}

const guard = strike(0, -5, 8, 52, 70, -8, 40)
export const ASSASSIN_POSES = {
    ...poses,
    atk1_ready: guard,
    atk1_pull: strike(2, 6, -38, 102, 98, -42, 62),
    atk1_advance: strike(-.5, -6, 48, 45, 95, 4, 32),
    atk1_jab: strike(-2, -11, 98, 7, 90, 34, 6, { flash: 1 }),
    atk1_follow: strike(-1.5, -9, 85, 15, 82, 24, 18, { flash: .4 }),
    atk1_recover: guard,
    atk2_ready: guard,
    atk2_windup: strike(1.5, 4, 202, 24, 215, -135, -148),
    atk2_swing: strike(-.5, -4, 141, 9, 145, -85, -154),
    atk2_swipe: strike(-2, -9, 79, 9, 77, -26, -42, { cut: 1 }),
    atk2_recover: strike(0, -4, 14, 32, 48, 6, 22),
}

export const ASSASSIN_SKIN: SkinDef = {
    name: "skeleton_assassin",
    sources: [...skeletonFamilySources("sibling"), ...["defs", "front", "back", "side", "fx"].map(id => `parts/${id}.svg`)],
    parts: views.flatMap(parts),
    drawOrder: { front: order("front"), back: order("back"), side: order("side") },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, hood: "#292931", belt: "#37444b", blade: "#d6c5b8" },
    clips: SKELETON_CLIPS,
}
