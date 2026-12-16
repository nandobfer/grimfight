/**
 * Megumin skin, rig and clips (GRI-50): a slim fire spellcaster on the humanoid rig with a staff
 * (`weapon` bone) in the near hand. Keeps the identity of megumin.png: wide brown witch hat with gold
 * charms and a bent tip, long red hair, blue eyes, brown tunic and rust-red skirt, bare legs, brown
 * boots, a wooden staff with a cyan gem and fire magic. Art lives in ./parts/*.svg.
 *
 * Timing (LPC_SPELLCASTER_TIMING_REFERENCE): both attacks land where the class's one spellcast
 * attack lands (late in the animation), casting keeps the shoot-row loop, idle and walking keep the
 * LPC rows. The staff stays upright through idle, walk and casting (`staffAt`).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_TIMING_REFERENCE } from "../../../scripts/creature-rig/reference.ts"

/** Slimmer shoulders and hips than the base humanoid; the staff is held in the near (`L`) hand. */
export const MEGUMIN_RIG = armedRig(proportionedHumanoidRig("humanoid-megumin", { shoulder: -1, hip: -0.5 }), "handL")

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-boot-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-staff`, bone: "weapon", view, layer: "body" },
        { id: `${p}-flame`, bone: "weapon", view, layer: "fx", effect: "flame" },
        { id: `${p}-hat`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-hair-back", bone: "head", view: "front", layer: "body" },
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    { id: "f-hair", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    { id: "b-hair", bone: "head", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-hair-back", bone: "head", view: "side", layer: "body" },
    { id: "s-head", bone: "head", view: "side", layer: "body" },
    { id: "s-hair", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-thigh-l`, `${p}-thigh-r`, `${p}-boot-l`, `${p}-boot-r`, `${p}-foot-l`, `${p}-foot-r`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]
const staffArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-staff`, `${p}-flame`, `${p}-hand-l`, `${p}-glow-l`]

// --- Poses -------------------------------------------------------------------------------------

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Total rotation of a bone chain in one view (shared `bones` plus the view's additions). */
function chainRotation(pose: Pose, view: RigView, bones: readonly string[]): number {
    return bones.reduce((sum, bone) => sum + (pose.bones?.[bone]?.rot ?? 0) + (pose.views?.[view]?.[bone]?.rot ?? 0), 0)
}

const STAFF_CHAIN = ["root", "pelvis", "torso", "upperArmL", "lowerArmL", "handL", "weapon"] as const

/**
 * Turns the staff so it stands at `tilt` degrees from upright on screen in each view, whatever the
 * arm does (negative leans the top to screen-left: outward in front/back, forward in the side view).
 */
function staffAt(pose: Pose, tilt: Readonly<Record<RigView, number>>): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of VIEWS) views[view] = { weapon: { rot: tilt[view] - chainRotation(pose, view, STAFF_CHAIN) } }
    return layerPoses(pose, { views })
}

/** Resting grip: the staff hand a little forward, the free arm relaxed. */
const HOLD_ARMS: Pose["views"] = {
    ...frontBack({ upperArmL: { rot: 8 }, lowerArmL: { rot: -18 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 6 } }),
    side: { upperArmL: { rot: 10 }, lowerArmL: { rot: 18 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 6 } },
}

/** At rest the staff leans slightly outward (and forward in profile, clear of the face). */
const STAFF_REST = { front: -6, back: -6, side: -16 } as const

/** Light, quick steps; the staff arm keeps its grip instead of swinging. */
export const MEGUMIN_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 26,
    bob: 0.9,
    lean: -3,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.4,
    glow: 0.12,
}

const WALK_GRIP: Pose = {
    views: {
        ...frontBack({ lowerArmL: { rot: -12 } }),
        side: { upperArmL: { rot: 6 }, lowerArmL: { rot: 10 } },
    },
}

function walk(index: number, count: number): Pose {
    return staffAt(plantFeet(layerPoses(walkPose(index, count, MEGUMIN_WALK_STYLE), WALK_GRIP)), STAFF_REST)
}

/** Explosion chant loop: staff raised beside her, free hand lifted, the magic circle turning. */
function channel(index: number, count: number): Pose {
    const pulse = loopPulse(index, count)
    const circle = 0.9 + 0.18 * pulse
    return staffAt(
        {
            bones: {
                torso: { y: -0.5 * pulse },
                fxAura: { rot: (360 / 5 / count) * index, sx: circle, sy: circle },
                shadow: { sx: 1.15, sy: 1.1 },
            },
            views: {
                ...frontBack({ upperArmL: { rot: 46 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -112 - 6 * pulse }, lowerArmR: { rot: -22 } }),
                side: { upperArmL: { rot: 34 }, lowerArmL: { rot: 30 }, upperArmR: { rot: 118 + 6 * pulse }, lowerArmR: { rot: 18 } },
            },
            effects: { glow: 0.7 + 0.3 * pulse, aura: 0.45 + 0.55 * pulse, flame: 0.4 + 0.6 * pulse },
        },
        { front: -4, back: -4, side: -6 }
    )
}

const IDLE_REST = idlePose(0, 0.15, HOLD_ARMS)

const poses: Record<string, Pose> = {
    idle_0: staffAt(layerPoses(IDLE_REST, { effects: { flame: 0 } }), STAFF_REST),
    idle_1: staffAt(layerPoses(idlePose(1, 0.3, HOLD_ARMS), { effects: { flame: 0.15 } }), STAFF_REST),

    // First strike (fireball): the staff rises, the gem catches fire, she coils back and swings the
    // staff toward the target; the fireball leaves on the swing.
    atk1_ready: staffAt(layerPoses(IDLE_REST, { effects: { glow: 0.35, flame: 0.2 } }), STAFF_REST),
    atk1_raise: staffAt(
        {
            bones: { torso: { y: -0.5 } },
            views: {
                ...frontBack({ upperArmL: { rot: 62 }, lowerArmL: { rot: 12 }, upperArmR: { rot: -16 }, lowerArmR: { rot: 10 } }),
                side: { upperArmL: { rot: 82 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 }, torso: { rot: 3 } },
            },
            effects: { glow: 0.55, flame: 0.45 },
        },
        { front: -8, back: -8, side: 6 }
    ),
    atk1_charge: staffAt(
        {
            bones: { torso: { y: -1 } },
            views: {
                ...frontBack({ upperArmL: { rot: 96 }, lowerArmL: { rot: 18 }, upperArmR: { rot: -22 }, lowerArmR: { rot: 14 } }),
                side: { upperArmL: { rot: 100 }, lowerArmL: { rot: 14 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 10 }, torso: { rot: 5 } },
            },
            effects: { glow: 0.8, flame: 0.75 },
        },
        { front: -12, back: -12, side: 10 }
    ),
    atk1_coil: staffAt(
        {
            bones: { torso: { y: -1.2 }, pelvis: { y: 0.4 } },
            views: {
                ...frontBack({ upperArmL: { rot: 104 }, lowerArmL: { rot: 22 }, upperArmR: { rot: -30 }, lowerArmR: { rot: 18 }, torso: { rot: -2 } }),
                side: { upperArmL: { rot: 104 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -22 }, lowerArmR: { rot: 12 }, torso: { rot: 8 }, pelvis: { x: 0.8 } },
            },
            effects: { glow: 1, flame: 1 },
        },
        { front: -22, back: -22, side: 28 }
    ),
    atk1_strike: staffAt(
        {
            bones: { torso: { y: 0.5 } },
            views: {
                ...frontBack({ upperArmL: { rot: 30 }, lowerArmL: { rot: -16 }, upperArmR: { rot: 22 }, lowerArmR: { rot: 36 }, torso: { rot: 2 } }),
                side: { upperArmL: { rot: 64 }, lowerArmL: { rot: 6 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 10 }, torso: { rot: -8 }, pelvis: { x: -0.6 }, fxHand: { x: -1 } },
            },
            effects: { glow: 1, flame: 0.6, orb: 1 },
        },
        { front: -26, back: -26, side: -34 }
    ),
    atk1_follow: staffAt(
        {
            bones: { torso: { y: 0.3 } },
            views: {
                ...frontBack({ upperArmL: { rot: 30 }, lowerArmL: { rot: -2 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 24 }, fxHand: { y: 2, sx: 1.25, sy: 1.25 } }),
                side: { upperArmL: { rot: 56 }, lowerArmL: { rot: 8 }, upperArmR: { rot: 18 }, lowerArmR: { rot: 8 }, torso: { rot: -5 }, fxHand: { x: -4, sx: 1.25, sy: 1.25 } },
            },
            effects: { glow: 0.7, flame: 0.3, orb: 0.5, burst: 0.35 },
        },
        { front: -18, back: -18, side: -28 }
    ),

    // Second strike (explosion rune): the free hand rises and draws the circle, she gathers herself,
    // and thrusts both hands at the target as the rune bursts.
    atk2_ready: staffAt(layerPoses(IDLE_REST, { effects: { glow: 0.35, flame: 0.1 } }), STAFF_REST),
    atk2_gather: staffAt(
        {
            bones: { torso: { y: -0.5 } },
            views: {
                ...frontBack({ upperArmL: { rot: 24 }, lowerArmL: { rot: -8 }, upperArmR: { rot: -128 }, lowerArmR: { rot: -18 } }),
                side: { upperArmL: { rot: 22 }, lowerArmL: { rot: 22 }, upperArmR: { rot: 138 }, lowerArmR: { rot: 16 }, torso: { rot: 3 } },
            },
            effects: { glow: 0.75, aura: 0.25, flame: 0.3 },
        },
        { front: -6, back: -6, side: -10 }
    ),
    atk2_prep: staffAt(
        {
            bones: { torso: { y: -1 }, fxAura: { rot: 12, sx: 0.95, sy: 0.95 } },
            views: {
                ...frontBack({ upperArmL: { rot: 40 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -146 }, lowerArmR: { rot: -22 } }),
                side: { upperArmL: { rot: 30 }, lowerArmL: { rot: 26 }, upperArmR: { rot: 156 }, lowerArmR: { rot: 18 }, torso: { rot: 5 } },
            },
            effects: { glow: 1, aura: 0.55, flame: 0.6 },
        },
        { front: -8, back: -8, side: -6 }
    ),
    atk2_focus: staffAt(
        {
            bones: { torso: { y: 0.4 }, pelvis: { y: 0.5 }, fxAura: { rot: 24, sx: 1.02, sy: 1.02 } },
            views: {
                ...frontBack({ upperArmL: { rot: 34 }, lowerArmL: { rot: -4 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -30 }, torso: { rot: -1 } }),
                side: { upperArmL: { rot: 26 }, lowerArmL: { rot: 28 }, upperArmR: { rot: 160 }, lowerArmR: { rot: 22 }, torso: { rot: 7 }, pelvis: { x: 0.6 } },
            },
            effects: { glow: 1, aura: 0.8, flame: 1, burst: 0.25 },
        },
        { front: -10, back: -10, side: -4 }
    ),
    atk2_release: staffAt(
        {
            bones: { torso: { y: 0.6 }, fxAura: { rot: 36, sx: 1.08, sy: 1.08 } },
            views: {
                ...frontBack({ upperArmL: { rot: -14 }, lowerArmL: { rot: -30 }, upperArmR: { rot: 22 }, lowerArmR: { rot: 40 }, torso: { rot: 2 } }),
                side: { upperArmL: { rot: 66 }, lowerArmL: { rot: 8 }, upperArmR: { rot: 74 }, lowerArmR: { rot: 6 }, torso: { rot: -9 }, pelvis: { x: -0.6 } },
            },
            effects: { glow: 1, aura: 1, flame: 0.7, burst: 1 },
        },
        { front: 24, back: 24, side: -32 }
    ),
    atk2_recover: staffAt(
        {
            views: {
                ...frontBack({ upperArmL: { rot: 0 }, lowerArmL: { rot: -24 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 22 } }),
                side: { upperArmL: { rot: 40 }, lowerArmL: { rot: 12 }, upperArmR: { rot: 30 }, lowerArmR: { rot: 8 }, torso: { rot: -4 } },
            },
            effects: { glow: 0.6, aura: 0.3, flame: 0.3, burst: 0.4 },
        },
        { front: 10, back: 10, side: -26 }
    ),
}

/** LPC walk row: 9 frames. */
const WALK_FRAMES = 9
/** Number of unique poses in the channel loop. */
const CHANNEL_FRAMES = 7
const { cycles } = LPC_SPELLCASTER_TIMING_REFERENCE

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index, WALK_FRAMES)
for (let index = 0; index < CHANNEL_FRAMES; index++) poses[`cast_${index}`] = channel(index, CHANNEL_FRAMES)

export const MEGUMIN_POSES: PoseLibrary = poses

/**
 * Clips. Attacks play at `frames × attack speed`, so only the impact fraction matters: twelve ticks
 * with the impact on the eleventh keep the late landing of the spellcast attack, with at least two
 * ticks of anticipation and one of follow-through.
 */
export const MEGUMIN_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 4 / cycles.idle,
        frames: [
            { pose: "idle_0", hold: 2 },
            { pose: "idle_1", hold: 2 },
        ],
    },
    {
        action: "walking",
        frameRate: WALK_FRAMES / cycles.walking,
        frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })),
    },
    {
        action: "attacking1",
        frameRate: 12,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_raise", hold: 2 },
            { pose: "atk1_charge", hold: 3 },
            { pose: "atk1_coil", hold: 4 },
            { pose: "atk1_strike", impact: true },
            { pose: "atk1_follow" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_gather", hold: 3 },
            { pose: "atk2_prep", hold: 3 },
            { pose: "atk2_focus", hold: 3 },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: CHANNEL_FRAMES / cycles.casting,
        frames: Array.from({ length: CHANNEL_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const MEGUMIN_SKIN: SkinDef = {
    name: "megumin",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Arms over the head layer, so a raised staff passes in front of the hat brim.
        front: ["f-shadow", "f-aura-back", "f-hair-back", ...legs("f"), "f-skirt", "f-torso", "f-head", "f-hair", "f-hat", ...armR("f"), ...staffArm("f"), "f-orb", "f-burst", "f-aura-front"],
        // Facing away: what happens in front of her is behind her on screen; the hair covers her back.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", ...legs("b"), "b-skirt", "b-torso", ...armR("b"), ...staffArm("b"), "b-hair", "b-hat", "b-aura-front"],
        // Far arm and far leg behind the body, the hair down her back, staff arm in front.
        side: [
            "s-shadow",
            "s-aura-back",
            ...armR("s"),
            "s-thigh-r",
            "s-boot-r",
            "s-foot-r",
            "s-thigh-l",
            "s-boot-l",
            "s-foot-l",
            "s-skirt",
            "s-torso",
            "s-hair-back",
            "s-head",
            "s-hair",
            "s-hat",
            ...staffArm("s"),
            "s-orb",
            "s-burst",
            "s-aura-front",
        ],
    },
    outline: { color: "#2a140c", alphaThreshold: 150 },
    palette: {
        outline: "#2a140c",
        hatLight: "#9a7a48",
        hat: "#6e5130",
        hatDark: "#43301a",
        hairLight: "#ff7354",
        hair: "#d9342b",
        hairDark: "#8f1d1d",
        tunicLight: "#a07750",
        tunic: "#77522f",
        tunicDark: "#4a3019",
        skirt: "#853627",
        skin: "#f6d3bd",
        eyes: "#1f6aa8",
        boots: "#5a3a20",
        wood: "#8a5a2e",
        gem: "#5ee0f0",
        gold: "#f2c14e",
        fire: "#ff7a2e",
    },
    clips: MEGUMIN_CLIPS,
}
