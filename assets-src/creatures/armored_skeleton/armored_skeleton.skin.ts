import type { PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { aimWeapon } from "../rig/bowHold.ts"
import { armedRig } from "../rig/humanoid.ts"
import { layerPoses, plantFeet } from "../rig/poses.ts"
import { SKELETON_CLIPS } from "../skeleton/skeleton.skin.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopPoses,
    SKELETON_OUTLINE, SKELETON_PALETTE, SKELETON_RIG, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

export const ARMORED_RIG = armedRig(SKELETON_RIG, "handR")
const views: RigView[] = ["front", "back", "side"]

function parts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        ...skeletonBoneParts(view),
        { id: `${p}-plate`, view, bone: "torso", layer: "body" },
        { id: `${p}-shoulder`, view, bone: "upperArmR", layer: "body" },
        { id: `${p}-guard-l`, view, bone: "shinL", layer: "body" },
        { id: `${p}-guard-r`, view, bone: "shinR", layer: "body" },
        { id: `${p}-shield`, view, bone: "handL", layer: "body" },
        { id: `${p}-sword`, view, bone: "weapon", layer: "body" },
        { id: `${p}-thrust`, view, bone: "weapon", layer: "fx", effect: "thrust" },
        { id: `${p}-cut`, view, bone: "weapon", layer: "fx", effect: "cut" },
    ]
}

function order(view: RigView) {
    const p = VIEW_PREFIX[view]
    const sword = [`${p}-sword`, `${p}-thrust`, `${p}-cut`]
    return skeletonDrawOrder(view, {
        behind: view === "back" ? ["b-shield", ...sword] : view === "side" ? sword : [],
        torso: [`${p}-guard-r`, `${p}-guard-l`, `${p}-plate`],
        front: [`${p}-shoulder`, ...(view === "front" ? sword : []), ...(view === "back" ? [] : [`${p}-shield`])],
    })
}

// The shield stays upright while the sword turns around its grip. Only replace arm rotations:
// the family still drives the skull, breathing, footfalls and channel pulse.
function guard(base: Pose, blade: number, profile: number, elbow: number, reach: number, brace = 0): Pose {
    let pose = layerPoses(base, { bones: { torso: { y: .6 } } })
    for (const view of views) {
        const side = view === "side"
        const arm = {
            ...pose.views?.[view],
            upperArmL: { rot: side ? -24 + brace : 12 + brace },
            lowerArmL: { rot: side ? -14 : 12 },
            upperArmR: { rot: side ? reach : view === "back" ? Math.min(elbow, -6) : elbow },
            lowerArmR: { rot: side ? 72 - reach * .8 : elbow * .4 },
        }
        pose = { ...pose, views: { ...pose.views, [view]: arm } }
        pose = aimWeapon(ARMORED_RIG, pose, view, "handL", "lowerArmL", 0)
        const back = blade > 90 ? -65 : -blade
        pose = aimWeapon(ARMORED_RIG, pose, view, "weapon", "handR", side ? profile : view === "front" ? blade : back)
    }
    // Foreshorten the blade coming towards the camera, including its tip glint.
    return layerPoses(pose, { views: { front: { weapon: { sx: .74 } } } })
}

const loops = skeletonLoopPoses()
for (const [key, pose] of Object.entries(loops)) {
    const pulse = pose.effects?.dust ?? 0
    const sway = pulse ? pulse * 12 : pose.views?.side?.upperArmL?.rot ?? 0
    const step = key.startsWith("walk_") ? layerPoses(pose, { bones: { pelvis: { y: -.9 } } }) : pose
    loops[key] = guard(step, 130 - pulse * 60, 185 + sway - pulse * 32, 9 + sway * .2, 26 + sway * .5, pulse * 24)
}

function strike(blade: number, profile: number, elbow: number, reach: number, lean: number, effects = {}): Pose {
    const stance = skeleton({
        views: {
            front: { torso: { rot: -lean / 3, y: lean / 14 } },
            back: { torso: { rot: lean / 3, y: -lean / 14 } },
            side: { torso: { rot: -lean }, thighL: { rot: lean }, thighR: { rot: -lean } },
        },
        effects,
    })
    return plantFeet(guard(stance, blade, profile, elbow, reach, lean / 3))
}

// The two skeletons share the same thrust and slash rows (including holds and the impact tick).
export const ARMORED_POSES: PoseLibrary = {
    ...loops,
    // Hold the shield at the crest of the channel for two ticks, sharing the same packed crop.
    cast_4: loops.cast_3,
    atk1_ready: loops.idle_0,
    atk1_pull: strike(73, 190, -24, -26, -9),
    atk1_advance: strike(99, 180, 2, 39, 4),
    atk1_jab: strike(96, 178, 32, 88, 12, { thrust: 1 }),
    atk1_follow: strike(110, 171, 24, 65, 10),
    atk1_recover: loops.idle_1,
    atk2_ready: loops.idle_1,
    atk2_windup: strike(-73, 277, -61, 151, -8),
    atk2_swing: strike(-62, 234, -32, 123, 2),
    atk2_swipe: strike(46, 155, 2, 76, 11, { cut: 1 }),
    // Keep the weight on the lead foot while the blade continues down past contact.
    atk2_recover: strike(82, 131, 17, 63, 11),
}

export const ARMORED_SKIN: SkinDef = {
    name: "armored_skeleton",
    sources: [...skeletonFamilySources("sibling"), "parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts: views.flatMap(parts),
    drawOrder: { front: order("front"), back: order("back"), side: order("side") },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, iron: "#786f80", oak: "#66371e" },
    clips: SKELETON_CLIPS,
}
