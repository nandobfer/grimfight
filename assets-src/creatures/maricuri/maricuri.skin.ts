import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, HUMANOID_CLIPS, HUMANOID_POSES, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

// Slender adult alchemist. The narrow coat shoulders sit below an exposed neck.
export const MARICURI_RIG = proportionedHumanoidRig("humanoid-maricuri", { shoulder: -2, headDrop: -2, arm: 1 })

const gait: WalkStyle = { ...DEFAULT_WALK_STYLE, stride: 29, knee: 34, lift: 2.6, bob: 0.6, armSwing: 25, pelvisSway: 2, glow: 0 }
const walk = Array.from({ length: WALK_FRAMES }, (_, i) => {
    const step = Math.sin(2 * Math.PI * i / WALK_FRAMES)
    return [`walk_${i}`, plantFeet(layerPoses(walkPose(i, WALK_FRAMES, gait), {
        bones: { head: { rot: -2 * step }, pelvis: { y: -0.35 } },
    }))] as const
})

// Wind the throwing arm back in profile, out and up in the foreshortened views.
function wind(raise: number, pull: number): Pose {
    const lift = sideArms(raise, -18, 45, -8)
    return {
        bones: { torso: { rot: -5 }, head: { rot: 4 } },
        views: { front: lift, back: lift, side: { ...sideArms(-pull, 26, -65, 18), torso: { rot: 14 } } },
        effects: { vial: 1 },
    }
}

function release(lean: number, height: number, effects: Record<string, number>): Pose {
    return plantFeet({
        bones: { torso: { rot: lean }, head: { rot: -lean / 2 } },
        views: {
            front: sideArms(5, -30, -68, 12),
            back: sideArms(94 + height, -20, 17, -10),
            // Lower the hips into the lunge: the angled legs shorten their vertical reach.
            side: { ...sideArms(76 + height, -37, 8, 14), pelvis: { y: 0.65 }, thighL: { rot: 23 }, thighR: { rot: -18 }, shinL: { rot: -10 } },
        },
        effects,
    })
}

const rest = HUMANOID_POSES.idle_0
const recover = layerPoses(HUMANOID_POSES.idle_1, { bones: { head: { rot: 3 }, torso: { y: -0.4 } } })
const follow = release(-6, -20, { splash: 0.38 })
export const MARICURI_POSES: PoseLibrary = {
    ...Object.fromEntries(walk),
    idle_0: rest, idle_1: recover,
    atk1_ready: rest, atk1_windup: wind(48, 60), atk1_charge: wind(90, 105),
    atk1_strike: release(-10, 22, { splash: 1 }), atk1_follow: follow, atk1_recover: recover,
    atk2_ready: rest, atk2_gather: wind(15, 20), atk2_prep: wind(48, 60),
    atk2_release: release(-4, 0, { splash: 1 }), atk2_recover: follow,
    // castAbility launches on entry. Only the uncorking flash and its residue follow the hand.
    cast_0: release(-9, 18, { large: 1, flare: 0.8 }),
    cast_1: release(-12, 26, { splash: 1, flare: 1 }),
    cast_2: release(-10, 22, { splash: 1, flare: 0.7 }),
    cast_3: release(-10, 22, { splash: 1 }),
    cast_4: follow, cast_5: recover, cast_6: rest,
}

const legs = ["thighR", "shinR", "footR", "thighL", "shinL", "footL", "pelvis"]
const near = ["upperArmL", "lowerArmL", "handL"]
const far = ["upperArmR", "lowerArmR", "handR"]
const parts: PartDef[] = []
function viewParts(view: RigView, order: string[]) {
    const bones: Record<string, string> = { locks: "head", goggles: "head", belt: "torso" }
    const effects = ["vial", "large", "flare", "splash"]
    return ["shadow", ...order, ...effects].map(slot => {
        const id = `${view}-${slot}`
        const effect = effects.includes(slot)
        parts.push({ id, view, bone: effect ? "handL" : bones[slot] ?? slot,
            layer: effect ? "fx" : slot === "shadow" ? "shadow" : "body", effect: effect ? slot : undefined })
        return id
    })
}

const drawOrder = {
    front: viewParts("front", ["locks", ...legs, "torso", "belt", ...far, ...near, "head", "goggles"]),
    back: viewParts("back", [...legs, ...far, "torso", "belt", ...near, "head", "locks", "goggles"]),
    side: viewParts("side", [...far, ...legs, "torso", "belt", "locks", "head", "goggles", ...near]),
}

export const MARICURI_SKIN: SkinDef = {
    name: "maricuri", sources: ["parts/body.svg", "parts/head.svg", "parts/alchemy.svg"], parts, drawOrder,
    outline: { color: "#17202c", alphaThreshold: 150 },
    palette: { outline: "#17202c", hair: "#498335", coat: "#eff7ff", brass: "#edb84e", venom: "#a5ed35" },
    clips: HUMANOID_CLIPS.map(clip => clip.action === "idle" ? {
        ...clip, frameRate: 3, frames: clip.frames.map(({ pose }) => ({ pose })),
    } : clip),
    portrait: { crop: { x: 21, y: 10, size: 22 } },
}
