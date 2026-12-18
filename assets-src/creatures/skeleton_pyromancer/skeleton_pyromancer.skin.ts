import type { ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_ATTACK } from "../../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import { lpcSpritesheetFrameRate } from "../../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { frontArms, layerPoses, plantFeet, sideArms } from "../rig/poses.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopClips,
    skeletonLoopPoses, SKELETON_OUTLINE, SKELETON_PALETTE, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

const phases = ["a", "b", "c"]
const kit = new Map([
    ["upperarm-l", "sleeve-l"], ["upperarm-r", "sleeve-r"], ["forearm-l", "cuff-l"], ["forearm-r", "cuff-r"],
    ["foot-l", "boot-l"], ["foot-r", "boot-r"], ["pelvis", "robe"], ["torso", "mantle"], ["head", "horns"],
])

function costume(view: RigView) {
    const p = VIEW_PREFIX[view]
    const bones = skeletonBoneParts(view)
    const parts: PartDef[] = [...bones]
    const flames = phases.flatMap(phase => ["l", "r"].map(hand => {
        const id = `${p}-${hand}-${phase}`
        parts.push({ id, bone: hand === "l" ? "handL" : "handR", layer: "fx", effect: `fire-${phase}`, view })
        return id
    }))
    const burst = `${p}-burst`
    parts.push({ id: burst, bone: "root", layer: "fx", effect: "burst", view })
    const order = skeletonDrawOrder(view, view === "back" ? { behind: flames, front: [burst] } : { front: [...flames, burst] })
    // Fitted cloth follows each limb through the family's existing occlusion order.
    const draw = order.flatMap(id => {
        const slot = kit.get(id.slice(2))
        if (!slot) return [id]
        const gear = `${p}-${slot}`
        parts.push({ ...bones.find(part => part.id === id)!, id: gear })
        return [id, gear]
    })
    return { parts, draw }
}

// Split only lit holds. Each tick gets one phase; impact belongs to the first tick of a hold.
function withFlamePhases(clips: ClipDef[], base: Record<string, Pose>) {
    const poses: Record<string, Pose> = {}
    const phased = clips.map(clip => {
        let tick = 0
        const frames = clip.frames.flatMap(frame => {
            const pose = base[frame.pose]
            const fire = pose.effects?.fire
            const count = frame.hold ?? 1
            if (!fire) {
                poses[frame.pose] = pose
                tick += count
                return [frame]
            }
            return Array.from({ length: count }, (_, i) => {
                const phase = phases[tick++ % phases.length]
                const key = `${frame.pose}@${phase}`
                poses[key] = layerPoses(pose, { effects: { [`fire-${phase}`]: fire } })
                return { pose: key, impact: i === 0 && frame.impact }
            })
        })
        return { ...clip, frames }
    })
    return { poses, clips: phased }
}

function gesture(lift: number, bend: number, lean: number, fire: number, burst = 0): Pose {
    const straight = { ...frontArms(lift, bend), torso: { y: -lean / 10 }, head: { rot: lean / 4 } }
    return plantFeet(skeleton({
        views: {
            front: straight, back: straight,
            side: {
                ...sideArms(lift, lift - 20, bend, bend + 5),
                torso: { rot: lean }, pelvis: { x: lean / 8 }, head: { rot: lean / 3 },
                thighL: { rot: -lean }, thighR: { rot: lean },
            },
        },
        effects: { fire, burst },
    }))
}

const base = skeletonLoopPoses()
for (const [key, pose] of Object.entries(base)) {
    if (key.startsWith("walk_")) {
        base[key] = plantFeet(layerPoses(pose, { bones: { footL: { y: -0.8 }, footR: { y: -0.8 } } }))
    } else if (key.startsWith("cast_")) {
        base[key] = layerPoses(pose, { effects: { fire: pose.effects?.dust ?? 1 } })
    }
}

// One sweep from the chest, one overhead. Double the LPC clock to fit recovery after release.
function attack(action: "attacking1" | "attacking2"): ClipDef {
    const high = action === "attacking2"
    base.gather = gesture(16, -42, 4, 0.6)
    base[`${action}_charge`] = high ? gesture(94, 32, 10, 1) : gesture(35, 44, 8, 1)
    base[`${action}_swing`] = high ? gesture(67, 12, 2, 1) : gesture(15, 27, -3, 1)
    base.release = gesture(38, 28, -12, 0, 1)
    base.follow = gesture(24, 8, -6, 0)
    return {
        action, frameRate: 2 * lpcSpritesheetFrameRate(LPC_SPELLCASTER_ATTACK.usedFramesPerRow),
        frames: [
            { pose: "idle_0", hold: 2 }, { pose: "gather", hold: 2 },
            { pose: `${action}_charge`, hold: 4 }, { pose: `${action}_swing`, hold: 2 },
            { pose: "release", impact: true }, { pose: "follow" },
        ],
    }
}

const [idle, walk, cast] = skeletonLoopClips()
const { poses, clips } = withFlamePhases([idle, walk, attack("attacking1"), attack("attacking2"), cast], base)
const [front, back, side] = [costume("front"), costume("back"), costume("side")]
export const PYROMANCER_POSES = poses
export const PYROMANCER_SKIN: SkinDef = {
    name: "skeleton_pyromancer",
    sources: [...skeletonFamilySources("sibling"), "parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts: [...front.parts, ...back.parts, ...side.parts],
    drawOrder: { front: front.draw, back: back.draw, side: side.draw },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, mantle: "#d52027", flame: "#ff6414" },
    clips,
}
