import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SHOOT_ATTACK_ROWS, lpcSpritesheetFrameRate } from "../../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { aimWeapon, reachArm } from "../rig/bowHold.ts"
import { armedRig } from "../rig/humanoid.ts"
import { layerPoses, plantFeet, WALK_FRAMES } from "../rig/poses.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopClips,
    skeletonLoopPoses, SKELETON_OUTLINE, SKELETON_PALETTE, SKELETON_RIG, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

export const ARCHER_RIG = armedRig(SKELETON_RIG, "handL")
const views = ["front", "back", "side"] as const
const strings = ["rest", "half", "full"] as const
type Draw = typeof strings[number]

function gear(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-bow`, bone: "weapon", view, layer: "body" },
        ...[...strings, "snap"].map((effect): PartDef => ({ id: `${p}-${effect}`, bone: "weapon", view, layer: "fx", effect })),
    ]
}

function order(view: RigView) {
    const bow = gear(view).map(part => part.id)
    if (view === "back") return skeletonDrawOrder(view, { behind: bow })
    return skeletonDrawOrder(view).flatMap(id => id.endsWith("-hand-l") ? [...bow, id] : [id])
}

// The string is drawn in bow space in fx.svg; front and back foreshorten the depth by 30%.
export function nockPoint(pose: Pose, view: RigView, draw: Draw) {
    const depth = { rest: 4.3, half: 8, full: 15 }[draw]
    return apply(solveSkeleton(ARCHER_RIG, pose, view).get("weapon")!, { x: depth * (view === "side" ? 1 : 0.7), y: 0 })
}

/** Lift from a slung diagonal to shoulder height; after release the loose hand recoils past the jaw. */
function hold(body: Pose, lift: number, cant: number, draw: Draw = "rest", recoil = 0, snap = false): Pose {
    let pose = body
    for (const view of views) {
        const side = view === "side"
        const grip = { x: side ? 24 - 4 * lift : 19 + 6 * lift, y: 37 - 7 * lift }
        pose = reachArm(ARCHER_RIG, pose, view, "L", grip)
        pose = aimWeapon(ARCHER_RIG, pose, view, "weapon", "handL", -46 * (1 - lift) + cant)
        if (draw !== "rest" || recoil) {
            const hand = draw === "rest" ? { x: (side ? 35 : 36) + 6 * recoil, y: 37 - 9 * recoil } : nockPoint(pose, view, draw)
            pose = reachArm(ARCHER_RIG, pose, view, "R", hand)
        }
    }
    return layerPoses(pose, { effects: { [draw]: 1, snap: snap ? 1 : 0 } })
}

export const ARCHER_POSES = skeletonLoopPoses()
for (const [key, pose] of Object.entries(ARCHER_POSES)) {
    const phase = Number(key.split("_")[1])
    const walking = key.startsWith("walk_")
    const swing = walking ? Math.sin(phase * 2 * Math.PI / WALK_FRAMES) : phase % 2 - 0.5
    // Lift the trailing toes and their outline clear of the pivot on the downstroke.
    const body = walking ? plantFeet(layerPoses(pose, { bones: { footL: { y: -0.9 }, footR: { y: -0.9 } } })) : pose
    ARCHER_POSES[key] = hold(body, key.startsWith("cast_") ? 0.65 : 0.06 * swing, 3 * swing)
}

function shot(action: keyof typeof LPC_SHOOT_ATTACK_ROWS): ClipDef {
    const row = LPC_SHOOT_ATTACK_ROWS[action]
    const tilted = action === "attacking2"
    function draw(lift: number, state: Draw, lean: number, recoil = 0, snap = false): Pose {
        const body = plantFeet(skeleton({
            bones: { head: { rot: -lean / 3 }, thighL: { rot: -lean }, thighR: { rot: lean } },
            views: { side: { torso: { rot: lean } }, front: { torso: { rot: lean / 2 } }, back: { torso: { rot: lean / 2 } } },
        }))
        // Both shots share the pickup, nocking and recovery. Cant only at full draw and follow-through.
        return hold(body, lift, tilted && lift >= 0.9 ? -19 : 0, state, recoil, snap)
    }
    const stages = {
        raise: draw(0.48, "rest", 3, 0.35),
        nock: draw(0.8, "half", 2),
        aim: draw(1, "full", tilted ? -6 : 0),
        release: draw(1, "rest", tilted ? -10 : -4, 1, true),
        follow: draw(0.9, "rest", -5, 0.8),
        lower: draw(0.4, "rest", -2, 0.3),
    }
    for (const [stage, pose] of Object.entries(stages)) ARCHER_POSES[`${action}_${stage}`] = pose
    return {
        action,
        frameRate: lpcSpritesheetFrameRate(row.usedFramesPerRow),
        frames: [
            { pose: "idle_0" }, { pose: `${action}_raise`, hold: 2 }, { pose: `${action}_nock`, hold: 2 },
            { pose: `${action}_aim`, hold: 3 }, { pose: `${action}_release`, impact: true },
            { pose: `${action}_follow`, hold: 2 }, { pose: `${action}_lower` }, { pose: "idle_0" },
        ],
    }
}

const [idle, walk, cast] = skeletonLoopClips()
export const ARCHER_SKIN: SkinDef = {
    name: "skeleton_archer",
    sources: [...skeletonFamilySources("sibling"), "parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts: views.flatMap(view => [...skeletonBoneParts(view), ...gear(view)]),
    drawOrder: { front: order("front"), back: order("back"), side: order("side") },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, wood: "#54475c", leather: "#703e2e", cord: "#f8eac9" },
    clips: [idle, walk, shot("attacking1"), shot("attacking2"), cast],
}
