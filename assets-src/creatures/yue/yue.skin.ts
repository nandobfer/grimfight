/**
 * Yue skin, rig and clips (GRI-72): a slim ranged conjurer on the humanoid rig with a staff
 * (`weapon` bone) in the right hand, the one on screen-right in the front view, as in yue.svg. Keeps
 * the identity of yue.svg: brown skin, pink hair with a fringe and two curly side buns, green robe
 * with a light green collar, brown belt pouches, brown boots and a wooden staff with a pink orb;
 * her magic is pink (spark on the strikes, ring and star while channeling). Art lives in ./parts/*.svg.
 *
 * Timing (SVG_TIMING_REFERENCE): the clips keep the loop lengths of yue.svg and land each attack on
 * the same frame (8 ticks with the impact on the 5th, 6 ticks with the impact on the 4th). The staff
 * keeps its screen angle through every pose (`staffAt`, shared with Megumin): carried low and
 * trailing in profile while idle and walking, as in yue.svg.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { staffAt } from "../rig/staff.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Hand that holds the staff: screen-right in the front and back views, the far hand in profile. */
export const YUE_STAFF_HAND = "handR"

/** Slimmer shoulders and hips than the base humanoid, with the staff in the right hand. */
export const YUE_RIG = armedRig(proportionedHumanoidRig("humanoid-yue", { shoulder: -1, hip: -0.5 }), YUE_STAFF_HAND)

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-staff`, bone: "weapon", view, layer: "body" },
        { id: `${p}-orb`, bone: "weapon", view, layer: "fx", effect: "orb" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    { id: "f-hair", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    { id: "b-head", bone: "head", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-hair-back", bone: "head", view: "side", layer: "body" },
    { id: "s-head", bone: "head", view: "side", layer: "body" },
    { id: "s-hair", bone: "head", view: "side", layer: "body" },
]

/** Kit every frame carries (the staff and its orb), checked by the tests on every pose. */
export const YUE_KIT_PARTS: Readonly<Record<RigView, readonly string[]>> = {
    front: ["f-staff"],
    back: ["b-staff"],
    side: ["s-staff"],
}

const freeArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]

// --- Poses -------------------------------------------------------------------------------------

type Tilt = Readonly<Record<RigView, number>>

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Every Yue pose: the staff in her right hand at `tilt` degrees on screen. */
function staff(pose: Pose, tilt: Tilt): Pose {
    return staffAt(pose, tilt, YUE_STAFF_HAND)
}

/** Resting grip: the staff hand a little forward, the free arm relaxed. */
const HOLD_ARMS: Pose["views"] = {
    ...frontBack({ upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 10 } }),
    side: { upperArmL: { rot: 6 }, lowerArmL: { rot: 8 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 16 } },
}

/** At rest the staff leans out beside her; in profile it is carried low, trailing behind (yue.svg). */
const STAFF_REST: Tilt = { front: 8, back: -6, side: 72 }

/** Light, short steps of a conjurer; the staff hand barely swings. */
export const YUE_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 22,
    bob: 0.9,
    lean: -3,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.4,
    glow: 0,
}

function walk(index: number, count: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / count)
    // The staff rocks with the step, as it does in yue.svg.
    return staff(plantFeet(walkPose(index, count, YUE_WALK_STYLE)), { front: 7 + 6 * swing, back: -6 - 4 * swing, side: 72 + 8 * swing })
}

/** Channel loop: the staff raised upright before her, the free hand lifted, the pink ring turning. */
function channel(index: number, count: number): Pose {
    const pulse = loopPulse(index, count)
    const ring = 0.92 + 0.18 * pulse
    return staff(
        {
            bones: {
                torso: { y: -0.6 * pulse },
                fxAura: { y: -3 - 1.5 * pulse, rot: (72 / count) * index, sx: ring, sy: ring },
                shadow: { sx: 1.12, sy: 1.08 },
            },
            views: {
                ...frontBack({ upperArmL: { rot: 34 + 8 * pulse }, lowerArmL: { rot: 34 }, upperArmR: { rot: 14 + 12 * pulse }, lowerArmR: { rot: 124 } }),
                side: { upperArmL: { rot: 96 + 8 * pulse }, lowerArmL: { rot: 20 }, upperArmR: { rot: 62 + 20 * pulse }, lowerArmR: { rot: 44 } },
            },
            effects: { aura: 0.45 + 0.55 * pulse, orb: 0.5 + 0.5 * pulse },
        },
        { front: 6, back: 6, side: -16 }
    )
}

const IDLE_REST = idlePose(0, 0, HOLD_ARMS)

const poses: Record<string, Pose> = {
    idle_0: staff(layerPoses(IDLE_REST, { effects: { orb: 0 } }), STAFF_REST),
    idle_1: staff(layerPoses(idlePose(1, 0, HOLD_ARMS), { effects: { orb: 0.25 } }), { front: 5, back: -4, side: 70 }),

    // First strike: an arcing staff blow. She lifts the staff over her shoulder, the orb lights up,
    // then she brings it down across the target with a pink spark, and the staff follows through.
    // Both attacks start from the resting pose itself, so the atlas shares those frames with idle.
    atk1_ready: staff(layerPoses(IDLE_REST, { effects: { orb: 0 } }), STAFF_REST),
    atk1_windup: staff(
        {
            bones: { torso: { y: -0.5 } },
            views: {
                front: { upperArmR: { rot: -80 }, lowerArmR: { rot: -14 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -4 }, torso: { rot: 2 } },
                back: { upperArmR: { rot: -24 }, lowerArmR: { rot: 22 }, upperArmL: { rot: 10 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: 118 }, lowerArmR: { rot: 12 }, upperArmL: { rot: -12 }, lowerArmL: { rot: 14 }, torso: { rot: 5 } },
            },
            effects: { orb: 0.6 },
        },
        { front: -24, back: 24, side: 44 }
    ),
    atk1_charge: staff(
        {
            bones: { torso: { y: -1 } },
            views: {
                front: { upperArmR: { rot: -96 }, lowerArmR: { rot: -20 }, upperArmL: { rot: 18 }, lowerArmL: { rot: -4 }, torso: { rot: 3 } },
                back: { upperArmR: { rot: -32 }, lowerArmR: { rot: 30 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: 134 }, lowerArmR: { rot: 14 }, upperArmL: { rot: -18 }, lowerArmL: { rot: 16 }, torso: { rot: 8 } },
            },
            effects: { orb: 1 },
        },
        { front: -36, back: 32, side: 60 }
    ),
    atk1_strike: staff(
        {
            bones: { torso: { y: 0.6 } },
            views: {
                front: { upperArmR: { rot: -12 }, lowerArmR: { rot: 14 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -8 }, torso: { rot: -2 }, fxHand: { x: 3 } },
                back: { upperArmR: { rot: -150 }, lowerArmR: { rot: -8 }, upperArmL: { rot: 6 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: 50 }, lowerArmR: { rot: 4 }, upperArmL: { rot: 22 }, lowerArmL: { rot: 10 }, torso: { rot: -10 }, fxHand: { x: -1, y: 3 } },
            },
            effects: { orb: 0.8, burst: 1 },
        },
        { front: 36, back: -52, side: -70 }
    ),
    atk1_follow: staff(
        {
            bones: { torso: { y: 0.4 } },
            views: {
                front: { upperArmR: { rot: -6 }, lowerArmR: { rot: 16 }, upperArmL: { rot: 6 }, lowerArmL: { rot: -8 }, torso: { rot: -2 }, fxHand: { x: 4, y: 1, sx: 1.25, sy: 1.25 } },
                back: { upperArmR: { rot: -160 }, lowerArmR: { rot: -10 }, upperArmL: { rot: 6 }, lowerArmL: { rot: -6 }, fxHand: { y: -2, sx: 1.25, sy: 1.25 } },
                side: { upperArmR: { rot: 40 }, lowerArmR: { rot: 6 }, upperArmL: { rot: 16 }, lowerArmL: { rot: 10 }, torso: { rot: -7 }, fxHand: { x: -4, y: 4, sx: 1.25, sy: 1.25 } },
            },
            effects: { orb: 0.5, burst: 0.45 },
        },
        { front: 44, back: -66, side: -112 }
    ),
    atk1_recover: staff(
        {
            views: {
                front: { upperArmR: { rot: -12 }, lowerArmR: { rot: 12 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 } },
                back: { upperArmR: { rot: -60 }, lowerArmR: { rot: 4 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: 26 }, lowerArmR: { rot: 14 }, upperArmL: { rot: 8 }, lowerArmL: { rot: 8 }, torso: { rot: -3 } },
            },
            effects: { orb: 0.3 },
        },
        { front: 34, back: -14, side: -30 }
    ),

    // Second strike: a staff thrust. She pulls the staff back level at her shoulder, the orb flares,
    // then she drives the orb at the target with a short lunge and a pink spark.
    atk2_ready: staff(layerPoses(IDLE_REST, { effects: { orb: 0 } }), STAFF_REST),
    atk2_gather: staff(
        {
            bones: { torso: { y: -0.4 } },
            views: {
                front: { upperArmR: { rot: 8 }, lowerArmR: { rot: 34 }, upperArmL: { rot: 10 }, lowerArmL: { rot: -6 } },
                back: { upperArmR: { rot: -8 }, lowerArmR: { rot: 40 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: -26 }, lowerArmR: { rot: 72 }, upperArmL: { rot: 14 }, lowerArmL: { rot: 16 }, torso: { rot: 5 }, pelvis: { x: 0.8 } },
            },
            effects: { orb: 0.6 },
        },
        { front: 62, back: 22, side: -88 }
    ),
    atk2_prep: staff(
        {
            bones: { torso: { y: -0.8 } },
            views: {
                front: { upperArmR: { rot: 16 }, lowerArmR: { rot: 52 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -6 }, torso: { rot: 2 } },
                back: { upperArmR: { rot: 2 }, lowerArmR: { rot: 66 }, upperArmL: { rot: 10 }, lowerArmL: { rot: -6 } },
                side: { upperArmR: { rot: -42 }, lowerArmR: { rot: 86 }, upperArmL: { rot: 18 }, lowerArmL: { rot: 18 }, torso: { rot: 8 }, pelvis: { x: 1.2 }, thighL: { rot: 6 }, thighR: { rot: -6 } },
            },
            effects: { orb: 1 },
        },
        { front: 76, back: 28, side: -92 }
    ),
    atk2_release: staff(
        {
            bones: { torso: { y: 0.6 } },
            views: {
                front: { upperArmR: { rot: -12 }, lowerArmR: { rot: -6 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -8 }, torso: { rot: -2 }, weapon: { sy: 0.78 }, fxHand: { x: 12, y: -8 } },
                back: { upperArmR: { rot: -130 }, lowerArmR: { rot: -4 }, upperArmL: { rot: 6 }, lowerArmL: { rot: -6 }, weapon: { sy: 0.78 }, fxHand: { x: 8, y: -2 } },
                side: {
                    upperArmR: { rot: 56 },
                    lowerArmR: { rot: 4 },
                    upperArmL: { rot: 30 },
                    lowerArmL: { rot: 10 },
                    torso: { rot: -11 },
                    pelvis: { x: -1.2 },
                    thighL: { rot: 20 },
                    shinL: { rot: -4 },
                    thighR: { rot: -16 },
                    shinR: { rot: -8 },
                    fxHand: { x: -2, y: 1 },
                },
            },
            effects: { orb: 1, burst: 1 },
        },
        { front: 50, back: -20, side: -80 }
    ),
    atk2_recover: staff(
        {
            views: {
                front: { upperArmR: { rot: -10 }, lowerArmR: { rot: 8 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, fxHand: { x: 13, y: -7 } },
                back: { upperArmR: { rot: -90 }, lowerArmR: { rot: 6 }, upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, fxHand: { x: 12, y: -4 } },
                side: { upperArmR: { rot: 40 }, lowerArmR: { rot: 14 }, upperArmL: { rot: 12 }, lowerArmL: { rot: 10 }, torso: { rot: -4 }, pelvis: { x: -0.4 }, thighL: { rot: 8 }, thighR: { rot: -8 }, fxHand: { x: -8, y: 2 } },
            },
            effects: { orb: 0.5, burst: 0.35 },
        },
        { front: 40, back: -10, side: -60 }
    ),
}

// Attacks shift the weight: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index, WALK_FRAMES)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = channel(index, CAST_FRAMES)

export const YUE_POSES: PoseLibrary = poses

/** Same timing rules as the humanoid clips: loop lengths and impact frames of yue.svg. */
export const YUE_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 6,
        frames: [
            { pose: "idle_0", hold: 2 },
            { pose: "idle_1", hold: 2 },
        ],
    },
    {
        action: "walking",
        frameRate: 10,
        frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })),
    },
    {
        action: "attacking1",
        frameRate: 12,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_windup", hold: 2 },
            { pose: "atk1_charge" },
            { pose: "atk1_strike", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_gather" },
            { pose: "atk2_prep" },
            { pose: "atk2_release", hold: 2, impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const YUE_SKIN: SkinDef = {
    name: "yue",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // The staff in front of the robe, held by the right hand.
        front: [
            "f-shadow",
            "f-aura-back",
            "f-boot-l",
            "f-boot-r",
            "f-skirt",
            "f-torso",
            ...freeArm("f"),
            "f-head",
            "f-hair",
            "f-upperarm-r",
            "f-forearm-r",
            "f-staff",
            "f-hand-r",
            "f-orb",
            "f-burst",
            "f-aura-front",
        ],
        // Facing away: what happens in front of her is behind her on screen, and so is the staff (yue.svg).
        back: [
            "b-shadow",
            "b-burst",
            "b-staff",
            "b-orb",
            "b-aura-back",
            "b-boot-l",
            "b-boot-r",
            "b-skirt",
            "b-torso",
            ...freeArm("b"),
            "b-upperarm-r",
            "b-forearm-r",
            "b-hand-r",
            "b-head",
            "b-aura-front",
        ],
        // Far (staff) arm and far leg behind the body; the staff passes in front of the robe, as in yue.svg.
        side: [
            "s-shadow",
            "s-aura-back",
            "s-upperarm-r",
            "s-forearm-r",
            "s-boot-r",
            "s-boot-l",
            "s-skirt",
            "s-torso",
            "s-hair-back",
            "s-head",
            "s-hair",
            "s-staff",
            "s-hand-r",
            ...freeArm("s"),
            "s-orb",
            "s-burst",
            "s-aura-front",
        ],
    },
    outline: { color: "#1d1410", alphaThreshold: 150 },
    palette: {
        outline: "#1d1410",
        robeLight: "#34c46a",
        robe: "#16a34a",
        robeDark: "#14532d",
        collar: "#86efac",
        skin: "#7c4a2d",
        hairLight: "#f9a8d4",
        hair: "#ec4899",
        hairDark: "#be185d",
        pouch: "#92400e",
        belt: "#78350f",
        boots: "#4a2a17",
        wood: "#7c3f14",
        orb: "#ec4899",
        magic: "#fbcfe8",
    },
    clips: YUE_CLIPS,
}
