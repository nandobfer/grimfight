import type { ClipDef, PartDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_ATTACK_ROWS } from "../../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import { lpcSpritesheetFrameRate } from "../../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { frontArms, layerPoses, plantFeet, sideArms } from "../rig/poses.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopClips,
    skeletonLoopPoses, SKELETON_OUTLINE, SKELETON_PALETTE, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

const garments = new Map([
    ["head", "hood"], ["torso", "mantle"], ["pelvis", "robe"], ["foot-l", "boot-l"], ["foot-r", "boot-r"],
    ["upperarm-l", "sleeve-l"], ["upperarm-r", "sleeve-r"], ["forearm-l", "cuff-l"], ["forearm-r", "cuff-r"],
])

function outfit(view: RigView) {
    const p = VIEW_PREFIX[view]
    const bones = skeletonBoneParts(view)
    const parts: PartDef[] = [...bones,
        { id: `${p}-soul-l`, bone: "handL", view, layer: "fx", effect: "soulL" },
        { id: `${p}-soul-r`, bone: "handR", view, layer: "fx", effect: "soulR" },
        // Deathbolt starts at the sprite origin, not the rotated torso.
        { id: `${p}-burst`, bone: "root", view, layer: "fx", effect: "burst" },
    ]
    const hands = [`${p}-soul-l`, `${p}-soul-r`]
    const order = skeletonDrawOrder(view, {
        behind: view === "back" ? hands : [],
        front: view === "back" ? [`${p}-burst`] : [...hands, `${p}-burst`],
    }).flatMap(id => {
        const garment = garments.get(id.slice(2))
        if (!garment) return [id]
        const fitted = `${p}-${garment}`
        parts.push({ ...bones.find(part => part.id === id)!, id: fitted })
        return [id, fitted]
    })
    return { parts, order }
}

const poses = skeletonLoopPoses()
for (const [key, pose] of Object.entries(poses)) {
    if (key.startsWith("walk_")) {
        poses[key] = plantFeet(layerPoses(pose, { bones: { footL: { y: -0.8 }, footR: { y: -0.8 } } }))
    } else if (key.startsWith("cast_")) {
        const glow = pose.effects?.dust ?? 1
        poses[key] = layerPoses(pose, { effects: { soulL: glow, soulR: glow } })
    }
}

// The next attack opens in recoil, before the arms lift again. Both variants
// share the fading discharge and the initial draw, including when alternating.
const recoil = { ...frontArms(-8, -12), torso: { y: .7 }, head: { rot: 2 } }
poses.recoil = plantFeet(skeleton({
    views: {
        front: recoil, back: recoil,
        side: { ...sideArms(-14, -8, 9, 6), torso: { rot: -7 }, head: { rot: -2 } },
    },
    effects: { burst: .35 },
}))

// First gather the bolt in one palm; the second gesture sweeps both arms up, as in the LPC.
function attack(action: keyof typeof LPC_SPELLCASTER_ATTACK_ROWS): ClipDef {
    const twoHanded = action === "attacking2"
    const row = LPC_SPELLCASTER_ATTACK_ROWS[action]
    const gesture = (lift: number, bend: number, lean: number, charge: number, both: boolean, release = false) => {
        const facing = {
            ...frontArms(lift, bend),
            ...(!both && { upperArmR: { rot: 16 }, lowerArmR: { rot: 33 } }),
            torso: { rot: both ? 0 : lean / 2, y: -lean / 9 }, head: { rot: -lean / 3 },
        }
        return plantFeet(skeleton({
            views: {
                front: facing, back: facing,
                side: {
                    ...(release ? sideArms(-22, both ? 12 : -28, 15, 8) : sideArms(lift, both ? -lift : 8, bend, both ? -bend : 20)),
                    torso: { rot: lean }, head: { rot: lean / 4 }, pelvis: { x: lean / 10 },
                    thighL: { rot: -lean }, thighR: { rot: lean },
                },
            },
            effects: { soulL: charge, soulR: both ? charge : 0, burst: release ? 1 : 0 },
        }))
    }
    const sequence = [
        gesture(18, 35, 5, .4, false),
        gesture(twoHanded ? 78 : 54, 47, 11, 1, twoHanded),
        gesture(twoHanded ? 93 : 67, 27, 7, 1, twoHanded),
        gesture(42, 12, -2, 1, false),
        gesture(twoHanded ? 3 : -17, -22, -12, 0, twoHanded, true),
    ]
    const frames = sequence.map((pose, i) => {
        const key = `${action}_${i}`
        poses[key] = pose
        return { pose: key, impact: pose.effects?.burst === 1 }
    })
    return { action, frameRate: lpcSpritesheetFrameRate(row.usedFramesPerRow), frames: [{ pose: "recoil" }, ...frames] }
}

const [idle, walk, cast] = skeletonLoopClips()
const [front, back, side] = [outfit("front"), outfit("back"), outfit("side")]
export const NECROMANCER_SKIN: SkinDef = {
    name: "skeleton_necromancer",
    sources: [...skeletonFamilySources("sibling"), "parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts: [...front.parts, ...back.parts, ...side.parts],
    drawOrder: { front: front.order, back: back.order, side: side.order },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, cloak: "#242c32", deathbolt: "#9333ec" },
    clips: [idle, walk, attack("attacking1"), attack("attacking2"), cast],
}
export const NECROMANCER_POSES = poses
