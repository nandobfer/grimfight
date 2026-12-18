import type { ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_ATTACK } from "../../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import { lpcSpritesheetFrameRate } from "../../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { frontArms, layerPoses, plantFeet, sideArms } from "../rig/poses.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopClips,
    skeletonLoopPoses, SKELETON_OUTLINE, SKELETON_PALETTE, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

// Insert fitted cloth immediately above its bone, including the far arm behind the body.
const clothing = new Map([
    ["upperarm-l", "sleeve-l"], ["upperarm-r", "sleeve-r"], ["forearm-l", "cuff-l"], ["forearm-r", "cuff-r"],
    ["foot-l", "boot-l"], ["foot-r", "boot-r"], ["pelvis", "skirt"], ["torso", "sash"], ["head", "hood"],
])

function parts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    const bones = skeletonBoneParts(view)
    const gear = bones.flatMap(part => {
        const slot = clothing.get(part.id.slice(2))
        return slot ? [{ ...part, id: `${p}-${slot}` }] : []
    })
    return [
        ...bones, ...gear,
        { id: `${p}-ice-l`, bone: "handL", view, layer: "fx", effect: "iceL" },
        { id: `${p}-ice-r`, bone: "handR", view, layer: "fx", effect: "iceR" },
        // IceShard starts at the sprite origin, independent of the arm and torso rotation.
        { id: `${p}-burst`, bone: "root", view, layer: "fx", effect: "burst" },
    ]
}

function order(view: RigView) {
    const p = VIEW_PREFIX[view]
    const palms = [`${p}-ice-l`, `${p}-ice-r`]
    const burst = `${p}-burst`
    return skeletonDrawOrder(view, view === "back" ? { behind: palms, front: [burst] } : { front: [...palms, burst] }).flatMap(id => {
        const slot = clothing.get(id.slice(2))
        return slot ? [id, `${p}-${slot}`] : [id]
    })
}

const poses = skeletonLoopPoses()
for (const [key, pose] of Object.entries(poses)) {
    if (key.startsWith("walk_")) {
        // Boots are thicker than the bare bones. Keep the toes level on the downstroke.
        poses[key] = plantFeet(layerPoses(pose, { bones: { footL: { y: -0.8 }, footR: { y: -0.8 } } }))
        continue
    }
    const glow = key.startsWith("cast_") ? pose.effects?.dust ?? 1 : key === "idle_1" ? 0.45 : 0.24
    poses[key] = layerPoses(pose, { effects: { iceL: glow, iceR: glow } })
}

// Draw the cold into one palm, or open both arms like the original spellcast. On the last
// tick the torso carries through the release: there is no extra recovery tick in the LPC row.
function gesture(both: boolean, lift: number, elbow: number, lean: number, glow: number, release = false): Pose {
    const arms = frontArms(lift, elbow)
    const straight = {
        ...arms,
        ...(!both && { upperArmR: { rot: -10 + lean }, lowerArmR: { rot: 15 } }),
        torso: { y: -lean / 10, rot: both ? 0 : lean / 3 }, head: { rot: -lean / 4 },
    }
    return plantFeet(skeleton({
        views: {
            front: straight,
            back: straight,
            side: {
                ...(release ? sideArms(-19, both ? 9 : -28, 22, 6) : sideArms(lift, both ? -lift : 8, elbow, both ? -elbow : 15)),
                torso: { rot: lean }, pelvis: { x: lean / 9 }, head: { rot: lean / 3 },
                thighL: { rot: -lean }, thighR: { rot: lean },
            },
        },
        effects: { iceL: glow, iceR: both ? glow : 0, burst: release ? 1 : 0 },
    }))
}

function attack(action: "attacking1" | "attacking2"): ClipDef {
    const both = action === "attacking2"
    const sequence = [
        gesture(both, 30, 24, 4, 0.45),
        gesture(both, both ? 86 : 65, 43, 10, 1),
        gesture(both, 55, 18, 1, 1),
        gesture(both, both ? -6 : -20, both ? -16 : -19, -10, 0, true),
    ]
    const frames = sequence.map((pose, index) => {
        const key = `${action}_${index}`
        poses[key] = pose
        return { pose: key, hold: index === 1 ? 2 : 1, impact: pose.effects?.burst === 1 }
    })
    return {
        action,
        frameRate: lpcSpritesheetFrameRate(LPC_SPELLCASTER_ATTACK.usedFramesPerRow),
        frames: [{ pose: "idle_0" }, ...frames],
    }
}

const [idle, walk, cast] = skeletonLoopClips()
export const CRYOMANCER_SKIN: SkinDef = {
    name: "skeleton_cryomancer",
    sources: [...skeletonFamilySources("sibling"), "parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts: [...parts("front"), ...parts("back"), ...parts("side")],
    drawOrder: { front: order("front"), back: order("back"), side: order("side") },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, cloak: "#182433", ice: "#90eaff" },
    clips: [idle, walk, attack("attacking1"), attack("attacking2"), cast],
}
export const CRYOMANCER_POSES = poses
