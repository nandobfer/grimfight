/**
 * Rukia skin, rig and clips (GRI-63): an agile duelist on the humanoid rig, replacing the LPC sheet
 * `characters/rukia.png`. Keeps her silver bob, pale skin and cyan eyes, dressed in a black kimono
 * and hakama with ice-blue details (collar, obi, hems, sandal straps), an ice gem on the right cuff
 * and a short blade on a black grip with ice-blue diamonds in the left hand, with the rig's contour
 * and 3/4 perspective. Art lives in ./parts/*.svg.
 *
 * The blade is in her left hand, as on the LPC sheet. Her left hand is screen-right (`R`) in the
 * front view and screen-left (`L`) in the back view and the side view (near hand), so the blade
 * parts bind to the hand bone of each view instead of an `armedRig` weapon bone. The hand bone turns
 * the blade at the wrist.
 *
 * Timing: the LPC reference (`LPC_TIMING_REFERENCE`), like the zombie. Her attacks follow the LPC
 * rows she played: a thrust (attacking1) and an overhead slash with a pale arc (attacking2), both
 * landing on the LPC default impact frame. LPC sheets have no casting row, so the new casting loop
 * (a low guard while the blade gathers the cold of Frozen Blades) keeps the standard SVG cycle.
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Slender build: shoulders a pixel narrower than the base humanoid. */
export const RUKIA_RIG = proportionedHumanoidRig("humanoid-rukia", { shoulder: -1 })

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Hand bone that holds the blade (her left hand) in each view. */
const BLADE_HAND: Record<RigView, "handL" | "handR"> = { front: "handR", back: "handL", side: "handL" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-frost`, bone: "fxAura", view, layer: "fx", effect: "frost" },
        { id: `${p}-slash`, bone: "fxHand", view, layer: "fx", effect: "slash" },
        { id: `${p}-thrust`, bone: "fxHand", view, layer: "fx", effect: "thrust" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-blade`, bone: BLADE_HAND[view], view, layer: "body" },
        { id: `${p}-chill`, bone: BLADE_HAND[view], view, layer: "fx", effect: "chill" },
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

const legs = (p: string) => [`${p}-boot-l`, `${p}-boot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
/** The blade is drawn under the hand that grips it, the chill over both. */
const bladeArm = (p: string, arm: (p: string) => string[]) => {
    const [upper, forearm, hand] = arm(p)
    return [upper, forearm, `${p}-blade`, hand, `${p}-chill`]
}

export const RUKIA_SKIN_PARTS = parts

// --- Poses -------------------------------------------------------------------------------------

/** Ready guard: the blade low and angled forward in her left hand, the bracer arm relaxed. */
const guard: Pose = {
    views: {
        front: { upperArmL: { rot: 4 }, lowerArmL: { rot: -6 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 14 }, handR: { rot: -30 } },
        back: { upperArmL: { rot: 6 }, lowerArmL: { rot: -14 }, handL: { rot: 30 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 6 } },
        side: { upperArmL: { rot: 14 }, lowerArmL: { rot: 30 }, handL: { rot: 36 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 } },
    },
}

/** Agile walk: quick light steps, a small bounce and a slight forward lean. */
export const RUKIA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 28,
    knee: 30,
    bob: 0.9,
    lean: -5,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.6,
    glow: 0,
}

/** The blade hand keeps its grip while walking: the blade stays angled forward. */
const walkGrip: Pose = {
    views: {
        front: { lowerArmR: { rot: 8 }, handR: { rot: -30 } },
        back: { lowerArmL: { rot: -8 }, handL: { rot: 30 } },
        side: { lowerArmL: { rot: 20 }, handL: { rot: 36 } },
    },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, RUKIA_WALK_STYLE), walkGrip)
}

/** Frozen Blades: a low guard while the cold gathers on the blade and frost turns around her. */
function gather(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: {
            torso: { y: -0.4 * pulse },
            pelvis: { y: 0.4 },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.92 + 0.1 * pulse, sy: 0.92 + 0.1 * pulse },
        },
        views: {
            front: { upperArmL: { rot: 12 }, lowerArmL: { rot: -18 }, upperArmR: { rot: -12 - 4 * pulse }, lowerArmR: { rot: -18 }, handR: { rot: -40 } },
            back: { upperArmL: { rot: 12 + 4 * pulse }, lowerArmL: { rot: 18 }, handL: { rot: 40 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 18 } },
            side: { torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmL: { rot: 20 + 4 * pulse }, lowerArmL: { rot: 44 }, handL: { rot: 40 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 16 } },
        },
        effects: { chill: 0.5 + 0.5 * pulse, frost: 0.45 + 0.55 * pulse },
    }
}

const poses: Record<string, Pose> = {
    idle_0: idlePose(0, 0, guard.views),
    idle_1: idlePose(1, 0, guard.views),

    // First strike (LPC thrust row): the blade drawn back by the hip, then a lunge that drives it forward.
    atk1_ready: guard,
    atk1_draw: {
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { rot: -2, y: -0.4 }, upperArmR: { rot: -34 }, lowerArmR: { rot: -86 }, handR: { rot: 120 }, upperArmL: { rot: 10 }, lowerArmL: { rot: -12 } },
            back: { torso: { rot: 2, y: -0.4 }, upperArmL: { rot: 34 }, lowerArmL: { rot: 86 }, handL: { rot: -120 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 12 } },
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 10 }, thighR: { rot: -10 }, upperArmL: { rot: -40 }, lowerArmL: { rot: 95 }, handL: { rot: 35 }, upperArmR: { rot: 24 }, lowerArmR: { rot: 24 } },
        },
    },
    atk1_coil: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { rot: -3, y: -0.6 }, upperArmR: { rot: -40 }, lowerArmR: { rot: -96 }, handR: { rot: 136 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -14 } },
            back: { torso: { rot: 3, y: -0.6 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 96 }, handL: { rot: -136 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 14 } },
            side: {
                pelvis: { x: 2 },
                torso: { rot: 10 },
                thighL: { rot: 16 },
                shinL: { rot: -8 },
                thighR: { rot: -12 },
                shinR: { rot: -8 },
                upperArmL: { rot: -50 },
                lowerArmL: { rot: 108 },
                handL: { rot: 32 },
                upperArmR: { rot: 30 },
                lowerArmR: { rot: 28 },
            },
        },
    },
    atk1_thrust: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1 }, upperArmR: { rot: 26 }, lowerArmR: { rot: 4 }, handR: { rot: 0 }, upperArmL: { rot: -10 }, lowerArmL: { rot: 8 } },
            back: { torso: { y: -1 }, upperArmL: { rot: 160 }, lowerArmL: { rot: 6 }, handL: { rot: 0 }, upperArmR: { rot: 10 }, lowerArmR: { rot: -8 } },
            side: {
                pelvis: { x: -2 },
                torso: { rot: -12 },
                thighL: { rot: 26 },
                shinL: { rot: -4 },
                thighR: { rot: -22 },
                shinR: { rot: -14 },
                upperArmL: { rot: 82 },
                lowerArmL: { rot: 6 },
                handL: { rot: 2 },
                upperArmR: { rot: -28 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { thrust: 1 },
    },
    atk1_follow: {
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 0.8 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 2 }, handR: { rot: -6 }, upperArmL: { rot: -6 }, lowerArmL: { rot: 6 } },
            back: { torso: { y: -0.8 }, upperArmL: { rot: 140 }, lowerArmL: { rot: 8 }, handL: { rot: 4 }, upperArmR: { rot: 6 }, lowerArmR: { rot: -6 } },
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -10 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -12 },
                upperArmL: { rot: 70 },
                lowerArmL: { rot: 10 },
                handL: { rot: 8 },
                upperArmR: { rot: -24 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { thrust: 0.4 },
    },
    atk1_recover: {
        views: {
            front: { torso: { y: 0.3 }, upperArmR: { rot: 4 }, lowerArmR: { rot: 10 }, handR: { rot: -20 }, upperArmL: { rot: 2 }, lowerArmL: { rot: -4 } },
            back: { upperArmL: { rot: 40 }, lowerArmL: { rot: -10 }, handL: { rot: 20 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 6 } },
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmL: { rot: 30 }, lowerArmL: { rot: 24 }, handL: { rot: 30 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
        },
    },

    // Second strike (LPC slash row): the blade raised over the shoulder, then a cut that leaves a pale arc.
    atk2_ready: guard,
    atk2_raise: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { pelvis: { x: -1 }, torso: { rot: -3, y: -0.5 }, upperArmR: { rot: -104 }, lowerArmR: { rot: -30 }, handR: { rot: 0 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -10 } },
            back: { pelvis: { x: 1 }, torso: { rot: 3, y: -0.5 }, upperArmL: { rot: 104 }, lowerArmL: { rot: 30 }, handL: { rot: 0 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 10 } },
            side: {
                pelvis: { x: 1.5 },
                torso: { rot: 8 },
                thighL: { rot: 12 },
                thighR: { rot: -10 },
                shinR: { rot: -6 },
                upperArmL: { rot: -128 },
                lowerArmL: { rot: -24 },
                handL: { rot: -10 },
                upperArmR: { rot: 20 },
                lowerArmR: { rot: 20 },
            },
        },
    },
    atk2_cock: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { pelvis: { x: -1.4 }, torso: { rot: -4, y: -0.8 }, upperArmR: { rot: -122 }, lowerArmR: { rot: -38 }, handR: { rot: -4 }, upperArmL: { rot: 18 }, lowerArmL: { rot: -12 } },
            back: { pelvis: { x: 1.4 }, torso: { rot: 4, y: -0.8 }, upperArmL: { rot: 122 }, lowerArmL: { rot: 38 }, handL: { rot: 4 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 12 } },
            side: {
                pelvis: { x: 2 },
                torso: { rot: 11 },
                thighL: { rot: 16 },
                shinL: { rot: -8 },
                thighR: { rot: -12 },
                shinR: { rot: -8 },
                upperArmL: { rot: -150 },
                lowerArmL: { rot: -26 },
                handL: { rot: -12 },
                upperArmR: { rot: 26 },
                lowerArmR: { rot: 24 },
            },
        },
    },
    atk2_slash: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { pelvis: { x: 1.4 }, torso: { rot: 5, y: 0.6 }, upperArmR: { rot: 62 }, lowerArmR: { rot: 24 }, handR: { rot: 6 }, upperArmL: { rot: -18 }, lowerArmL: { rot: 10 } },
            back: { pelvis: { x: -1.4 }, torso: { rot: -5, y: 0.6 }, upperArmL: { rot: -62 }, lowerArmL: { rot: -24 }, handL: { rot: -6 }, upperArmR: { rot: 18 }, lowerArmR: { rot: -10 } },
            side: {
                pelvis: { x: -2 },
                torso: { rot: -14 },
                thighL: { rot: 24 },
                shinL: { rot: -6 },
                thighR: { rot: -22 },
                shinR: { rot: -12 },
                upperArmL: { rot: 58 },
                lowerArmL: { rot: 2 },
                handL: { rot: 0 },
                upperArmR: { rot: -24 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { slash: 1 },
    },
    atk2_follow: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { pelvis: { x: 1.2 }, torso: { rot: 6, y: 0.5 }, upperArmR: { rot: 84 }, lowerArmR: { rot: 16 }, handR: { rot: 18 }, upperArmL: { rot: -20 }, lowerArmL: { rot: 12 } },
            back: { pelvis: { x: -1.2 }, torso: { rot: -6, y: 0.5 }, upperArmL: { rot: -84 }, lowerArmL: { rot: -16 }, handL: { rot: -18 }, upperArmR: { rot: 20 }, lowerArmR: { rot: -12 } },
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -20 },
                shinR: { rot: -10 },
                upperArmL: { rot: 30 },
                lowerArmL: { rot: -4 },
                handL: { rot: 18 },
                upperArmR: { rot: -20 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { slash: 0.45 },
    },
}

// Lunges and wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = plantFeet(gather(index))

export const RUKIA_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of rukia.png (LPC): the thrust lands halfway, the slash at two
 * thirds, each after at least two ticks of anticipation. The casting loop keeps the standard cycle.
 */
export const RUKIA_CLIPS: readonly ClipDef[] = [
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
        frameRate: 10,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_draw", hold: 2 },
            { pose: "atk1_coil" },
            { pose: "atk1_thrust", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 10,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_raise", hold: 2 },
            { pose: "atk2_cock" },
            { pose: "atk2_slash", impact: true },
            { pose: "atk2_follow" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const RUKIA_SKIN: SkinDef = {
    name: "rukia",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-frost", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), "f-head", "f-hair", ...bladeArm("f", armR), "f-slash", "f-thrust"],
        // Facing away: what happens in front of her is behind her on screen.
        back: ["b-shadow", "b-slash", "b-thrust", "b-frost", ...legs("b"), "b-pelvis", "b-torso", ...bladeArm("b", armL), ...armR("b"), "b-hair"],
        // Far upper arm and far leg behind the body; the far forearm and hand over the torso, so the
        // gem bracer stays visible in profile (as on the LPC walk rows); blade arm over everything.
        side: [
            "s-shadow",
            "s-frost",
            "s-hair-back",
            "s-upperarm-r",
            "s-boot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-boot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-forearm-r",
            "s-hand-r",
            "s-head",
            "s-hair",
            ...bladeArm("s", armL),
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#0c0e10", alphaThreshold: 150 },
    palette: {
        outline: "#0c0e10",
        hairLight: "#ffffff",
        hair: "#b8bbbc",
        hairDark: "#8b9498",
        skin: "#f9d5ba",
        skinDark: "#e4a47c",
        eye: "#00cfdf",
        gem: "#00cfdf",
        kimonoLight: "#3a4152",
        kimono: "#1f2430",
        kimonoDark: "#0f1218",
        iceLight: "#c8f4fb",
        ice: "#7fe8f2",
        iceDeep: "#2b9fc0",
        grip: "#1a1e27",
        steel: "#b8bbbc",
        trail: "#e5e6c7",
        frost: "#7fe8f2",
    },
    clips: RUKIA_CLIPS,
    // The default crop (29 px at 18,11) ends inside the wide kimono sleeves at its bottom corners: one
    // pixel wider and two higher puts both corners between the sleeves and the head, keeping the
    // face, the ice-blue collar and the sleeves in view.
    portrait: { crop: { x: 17, y: 9, size: 30 } },
}
