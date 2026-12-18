import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, HUMANOID_CLIPS, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import { staffAt } from "../rig/staff.ts"
import { svgSpritesheetFrameRate } from "../../../src/game/creature/visual/SvgSpritesheetLayout.ts"
import type { PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

// A long neck, narrow shoulders and a steady right-handed grip. The free palm casts the water bolt.
export const RODOLFO_RIG = armedRig(proportionedHumanoidRig("humanoid-rodolfo", {
    shoulder: -2, headDrop: -2, headForward: -1, arm: 1,
}), "handR")

const slots = {
    shadow: "shadow", bootL: "footL", bootR: "footR", hem: "pelvis", coat: "torso", head: "head",
    sleeveL: "upperArmL", cuffL: "lowerArmL", palm: "handL",
    sleeveR: "upperArmR", cuffR: "lowerArmR", grip: "handR", staff: "weapon", crystal: "weapon",
    light: "weapon", water: "fxHand", fate: "weapon",
} as const
type Slot = keyof typeof slots
const free = ["sleeveL", "cuffL", "palm"] as const
const wand = ["sleeveR", "cuffR", "staff", "crystal", "grip", "light"] as const
const robe = ["bootR", "bootL", "hem", "coat"] as const
const parts: PartDef[] = []
function order(view: RigView, sequence: Slot[]): string[] {
    return sequence.map(slot => {
        const id = `${view}-${slot}`
        const fx = slot === "water" || slot === "fate" || slot === "light"
        parts.push({ id, view, bone: slots[slot], layer: fx ? "fx" : slot === "shadow" ? "shadow" : "body",
            ...(fx ? { effect: slot } : {}) })
        return id
    })
}

function hold(pose: Pose, front: number, side: number, back = front): Pose {
    return staffAt(plantFeet(pose), { front, side, back }, "handR")
}

const rest = { upperArmR: { rot: -8 }, lowerArmR: { rot: 22 }, lowerArmL: { rot: -12 } }
function breathe(index: number): Pose {
    return hold(idlePose(index, 0, { front: rest, back: rest, side: { upperArmR: { rot: -28 }, lowerArmR: { rot: -4 }, lowerArmL: { rot: 24 } } }), 6 - index * 2, 9 - index)
}

// A broad draw followed by an open-palm push, then a quicker underhand flick. The focus
// moves away from the palm in screen space (down / up / left) during follow-through.
function gather(turn: number, light: number): Pose {
    const arms = { upperArmL: { rot: -22 }, lowerArmL: { rot: -72 }, upperArmR: { rot: -turn }, lowerArmR: { rot: 18 } }
    return hold({
        views: { front: arms, back: arms, side: { torso: { rot: turn / 8 }, upperArmL: { rot: -32 }, lowerArmL: { rot: 98 }, upperArmR: { rot: -turn } } },
        effects: { light },
    }, -turn / 5, 12 + turn / 6)
}

function launch(flick: boolean, follow = false): Pose {
    const reach = follow ? 3 : 0
    const scale = follow ? 0.72 : 1
    return hold({
        bones: { fxHand: { sx: scale, sy: scale }, upperArmR: { rot: -12 }, lowerArmR: { rot: 16 } },
        views: {
            front: { upperArmL: { rot: -24 }, lowerArmL: { rot: flick ? -48 : -12 }, fxHand: { x: -6, y: -1 + reach } },
            back: { upperArmL: { rot: 126 }, lowerArmL: { rot: 16 }, fxHand: { x: -12, y: 3 - reach } },
            side: { torso: { rot: follow ? -4 : -9 }, upperArmL: { rot: flick ? 52 : 80 }, lowerArmL: { rot: flick ? 54 : 12 }, fxHand: { x: -7 - reach, y: -1 } },
        },
        effects: { light: follow ? 0.3 : 0.8, water: follow ? 0.55 : 1 },
    }, flick ? 19 : 9, flick ? 32 : 21)
}

const idle = breathe(0)
const poses: Record<string, Pose> = {
    idle_0: idle, idle_1: breathe(1),
    atk1_ready: idle, atk1_windup: gather(24, 0.4), atk1_charge: gather(48, 1),
    atk1_strike: launch(false), atk1_follow: launch(false, true), atk1_recover: breathe(1),
    atk2_ready: idle, atk2_gather: gather(8, 0.5), atk2_prep: gather(32, 1),
    atk2_release: launch(true), atk2_recover: launch(true, true),
}

const gait = { ...DEFAULT_WALK_STYLE, stride: 24, knee: 25, bob: 0.8, lean: -2, armSwing: 12, frontArmSwing: 4, lift: 1.5, glow: 0 }
for (let i = 0; i < WALK_FRAMES; i++) {
    const swing = Math.sin(2 * Math.PI * i / WALK_FRAMES)
    poses[`walk_${i}`] = hold(layerPoses(walkPose(i, WALK_FRAMES, gait), {
        views: { side: { upperArmR: { rot: -30 } } },
    }), 6 + 4 * swing, 10 + 5 * swing)
}
for (let i = 0; i < CAST_FRAMES; i++) {
    const pulse = loopPulse(i, CAST_FRAMES)
    const arms = { upperArmL: { rot: 48 + 22 * pulse }, lowerArmL: { rot: 64 }, upperArmR: { rot: -18 }, lowerArmR: { rot: -36 - 16 * pulse } }
    poses[`cast_${i}`] = hold({
        bones: { torso: { y: -pulse } },
        views: { front: arms, back: arms, side: { upperArmL: { rot: 78 + 22 * pulse }, lowerArmL: { rot: 35 }, upperArmR: { rot: 48 }, lowerArmR: { rot: 32 + 12 * pulse } } },
        effects: { fate: 0.35 + 0.65 * pulse, light: pulse },
    }, 3 - 4 * pulse, -22 - 6 * pulse)
}
export const RODOLFO_POSES: PoseLibrary = poses

export const RODOLFO_SKIN: SkinDef = {
    name: "rodolfo",
    portrait: { crop: { x: 17, y: 8, size: 32 } },
    sources: ["parts/paint.svg", "parts/body.svg", "parts/magic.svg"],
    parts,
    drawOrder: {
        front: order("front", ["shadow", ...robe, ...free, "head", ...wand, "water", "fate"]),
        back: order("back", ["shadow", ...free, ...wand, ...robe, "head", "water", "fate"]),
        side: order("side", ["shadow", ...wand, ...robe, "head", ...free, "water", "fate"]),
    },
    outline: { color: "#10142a", alphaThreshold: 150 },
    palette: { outline: "#10142a", robe: "#2b3a67", hair: "#e6e4de", gold: "#e6b755", water: "#66eaff" },
    // One tick per breath as in the SVG, including when stepping the preview manually.
    clips: HUMANOID_CLIPS.map(clip => clip.action === "idle"
        ? { ...clip, frameRate: svgSpritesheetFrameRate(clip.frames.length), frames: clip.frames.map(({ pose }) => ({ pose })) }
        : clip),
}
