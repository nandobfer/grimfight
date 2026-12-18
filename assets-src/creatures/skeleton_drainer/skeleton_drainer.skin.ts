import type { ClipDef, PartDef, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_ATTACK } from "../../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import { lpcSpritesheetFrameRate } from "../../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import { frontArms, layerPoses, plantFeet, sideArms } from "../rig/poses.ts"
import {
    skeleton, skeletonBoneParts, skeletonDrawOrder, skeletonFamilySources, skeletonLoopClips,
    skeletonLoopPoses, SKELETON_OUTLINE, SKELETON_PALETTE, VIEW_PREFIX,
} from "../skeleton/skeletonFamily.ts"

// Each piece follows the transform and occlusion of the bone it covers.
const robes = new Map([
    ["head", "hood"], ["torso", "mantle"], ["pelvis", "hem"],
    ...["l", "r"].flatMap(side => ["upperarm", "forearm", "foot"].map(bone => [`${bone}-${side}`, `cloth-${bone}-${side}`] as const)),
])

function dress(view: RigView) {
    const p = VIEW_PREFIX[view]
    const parts: PartDef[] = skeletonBoneParts(view).flatMap(part => {
        const slot = robes.get(part.id.slice(2))
        return slot ? [part, { ...part, id: `${p}-${slot}` }] : [part]
    })
    const hands = [`${p}-soul-l`, `${p}-soul-r`]
    const bolt = `${p}-bolt`
    parts.push(
        { id: hands[0], bone: "handL", view, layer: "fx", effect: "leftSoul" },
        { id: hands[1], bone: "handR", view, layer: "fx", effect: "rightSoul" },
        { id: bolt, bone: "root", view, layer: "fx", effect: "release" },
    )
    const order = skeletonDrawOrder(view, view === "back" ? { behind: hands, front: [bolt] } : { front: [...hands, bolt] }).flatMap(id => {
        const slot = robes.get(id.slice(2))
        return slot ? [id, `${p}-${slot}`] : [id]
    })
    return { parts, order }
}

export const DRAINER_POSES = skeletonLoopPoses()
for (const [key, pose] of Object.entries(DRAINER_POSES)) {
    if (key.startsWith("walk_")) {
        DRAINER_POSES[key] = plantFeet(layerPoses(pose, { bones: { footL: { y: -0.8 }, footR: { y: -0.8 } } }))
    } else if (key.startsWith("cast_")) {
        // Draw the light inward toward the beam, alternating the stronger palm.
        const pulse = pose.effects?.dust ?? 1
        const arms = frontArms(-44 + pulse * 12, 8)
        DRAINER_POSES[key] = layerPoses(pose, {
            views: { front: arms, back: arms, side: { ...sideArms(-52 + pulse * 8, -18, 23, 12), torso: { rot: -7 } } },
            effects: { leftSoul: pulse, rightSoul: 1.4 - pulse },
        })
    }
}

// Both releases lead with the same hand. Ease it back halfway on the next cycle's
// first tick, before resting on tick two, even when the two attacks alternate.
DRAINER_POSES.recover = plantFeet(skeleton({
    views: {
        front: frontArms(34, -12), back: frontArms(34, -12),
        side: { ...sideArms(45, 18, 6, 8), torso: { rot: -6 }, head: { rot: 2 } },
    },
}))

// A two-handed invocation like the LPC row and a sweeping, one-handed throw.
function attack(action: "attacking1" | "attacking2"): ClipDef {
    const sweep = action === "attacking2"
    function stage(label: string, lift: number, elbow: number, lean: number, light: number, hold = 1) {
        const pose = `${action}_${label}`
        const impact = label === "release"
        const arms = {
            ...frontArms(lift, elbow),
            ...(sweep && { upperArmR: { rot: -24 }, lowerArmR: { rot: 62 }, torso: { rot: lean * 0.55 } }),
        }
        const side = impact ? sideArms(83, sweep ? -28 : 66, 8, 14) : sideArms(lift, sweep ? -24 : lift - 14, elbow, 24)
        const gesture: Pose = {
            views: { front: arms, back: arms, side: { ...side, torso: { rot: lean }, head: { rot: -lean / 3 } } },
            effects: { leftSoul: light, rightSoul: sweep ? 0 : light, release: impact ? 1 : 0 },
        }
        DRAINER_POSES[pose] = plantFeet(skeleton(gesture))
        return { pose, hold, impact }
    }
    return {
        action, frameRate: lpcSpritesheetFrameRate(LPC_SPELLCASTER_ATTACK.usedFramesPerRow),
        frames: [
            { pose: "recover" }, { pose: "idle_0" },
            stage("charge", sweep ? 137 : 94, 26, 10, 1, 2),
            stage("gather", sweep ? 102 : 65, 15, 3, 1),
            stage("release", sweep ? 86 : 68, -16, -12, 0),
        ],
    }
}

const [idle, walk, cast] = skeletonLoopClips()
const front = dress("front"), back = dress("back"), side = dress("side")
export const DRAINER_SKIN: SkinDef = {
    name: "skeleton_drainer",
    sources: [...skeletonFamilySources("sibling"), "parts/robes.svg", "parts/souls.svg"],
    parts: [...front.parts, ...back.parts, ...side.parts],
    drawOrder: { front: front.order, back: back.order, side: side.order },
    outline: SKELETON_OUTLINE,
    palette: { ...SKELETON_PALETTE, hood: "#171922", mantle: "#771992", soul: "#82edff" },
    clips: [idle, walk, attack("attacking1"), attack("attacking2"), cast],
}
