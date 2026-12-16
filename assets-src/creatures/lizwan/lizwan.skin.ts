/**
 * Lizwan skin, rig and clips (GRI-52): the first character migrated from an LPC sheet. Keeps the
 * body of lizwan.png (green capelet, pale face with green eyes, near-black tunic, gloves and boots,
 * silver buckle, short dagger) but, by request, drops the hood: the head is uncovered, with white
 * hair parted on the side and a low ponytail tied at the nape with a green ribbon (unlike Iago's
 * high, dark one). A slim humanoid with a `weapon` bone in the near hand and a `ponytail` bone on
 * the head, so the tail sways on its own. Art lives in ./parts/*.svg.
 *
 * Movement contrast with the other rigged creatures: a light, quick assassin. A low forward lean,
 * a short fast stride with little bounce, and dagger strikes that coil tight before snapping out.
 * Timing follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`, as the zombie): the stab is the
 * LPC thrust row (8 frames) and the cut the slash row (6 frames), both landing on frame 5. LPC has
 * no casting row, so the poison channel keeps the standard SVG loop.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Point, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Nape where the ribbon ties the ponytail, per view (the tail hangs below it). */
const PONYTAIL_NAPE: Record<RigView, Point> = {
    front: { x: 37, y: 26.4 },
    back: { x: 32, y: 28.6 },
    side: { x: 35.2, y: 26.6 },
}

/**
 * The same rig with a `ponytail` bone on the head, jointed at the nape. Local to Lizwan, like the
 * weapon bone of `armedRig`: the generic humanoid and the other creatures keep their skeleton.
 */
function withPonytail(rig: RigDef): RigDef {
    const withNape = (view: RigView) => ({ ...rig.joints[view], ponytail: PONYTAIL_NAPE[view] })
    return {
        ...rig,
        name: `${rig.name}-ponytail`,
        bones: [...rig.bones, { name: "ponytail", parent: "head" }],
        joints: { front: withNape("front"), back: withNape("back"), side: withNape("side") },
    }
}

/** Shoulders and hips half a pixel narrower than the base humanoid; the dagger is in the near (`L`) hand. */
export const LIZWAN_RIG = withPonytail(armedRig(proportionedHumanoidRig("humanoid-lizwan", { shoulder: -0.5, hip: -0.5 }), "handL"))

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-venom`, bone: "fxAura", view, layer: "fx", effect: "venom" },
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
        { id: `${p}-cape`, bone: "torso", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
        { id: `${p}-ponytail`, bone: "ponytail", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-dagger`, bone: "weapon", view, layer: "body" },
        { id: `${p}-gleam`, bone: "weapon", view, layer: "fx", effect: "gleam" },
        { id: `${p}-drip`, bone: "weapon", view, layer: "fx", effect: "drip" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    { id: "f-hair-back", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    { id: "b-head", bone: "head", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-head", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-boot-l`, `${p}-boot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
/** The upper arm comes out under the capelet; forearm, hand and dagger are drawn over it. */
const daggerArm = (p: string) => [`${p}-forearm-l`, `${p}-dagger`, `${p}-hand-l`, `${p}-gleam`, `${p}-drip`]

// --- Poses -------------------------------------------------------------------------------------

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Assassin's crouch shared by every pose: shoulders low, torso leaning forward in profile. */
const posture: Pose = {
    views: {
        ...frontBack({ torso: { y: 0.4 } }),
        side: { torso: { rot: -4 }, head: { rot: 3 } },
    },
}

function lizwan(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

/** Ready guard: dagger held low and reversed along the forearm, the free hand loose. */
const guard: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 12 }, lowerArmL: { rot: -30 }, weapon: { rot: 60 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 10 } }),
        side: { upperArmL: { rot: 18 }, lowerArmL: { rot: 40 }, weapon: { rot: 20 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 14 } },
    },
}

/** Quick, light steps: short stride, low bounce, steady forward lean. */
export const LIZWAN_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 30,
    bob: 0.7,
    lean: -6,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 1.2,
    lift: 1.6,
    glow: 0,
}

/** The dagger hand keeps its grip while walking: forearm and blade stay near the guard angle. */
const walkGrip: Pose = {
    views: {
        ...frontBack({ lowerArmL: { rot: -24 }, weapon: { rot: 56 } }),
        side: { lowerArmL: { rot: 30 }, weapon: { rot: 18 } },
    },
}

/**
 * Ponytail swing (degrees) layered on a pose. In profile Lizwan faces left, so a negative turn lifts
 * the tail back, away from the face; `lift` shortens it in the front and back views (tail raised
 * toward or away from the camera).
 */
function ponytail(frontBack: number, side: number, lift = 0): Pose {
    const sway = { rot: frontBack, sy: 1 - lift }
    return { views: { front: { ponytail: sway }, back: { ponytail: sway }, side: { ponytail: { rot: side } } } }
}

function walk(index: number): Pose {
    // The tail swings against the step and trails a little behind while moving.
    const swing = Math.sin((2 * Math.PI * index) / WALK_FRAMES)
    // Soles kept flat in profile: with the short, crouched stride a tilted boot tip dipped below the feet line.
    return plantFeet(lizwan(walkPose(index, WALK_FRAMES, LIZWAN_WALK_STYLE), walkGrip, ponytail(-7 * swing, -7 - 5 * swing)))
}

/** Deadly Poison: the dagger raised before the face, venom dripping from it, the halo pulsing around him. */
function venom(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return lizwan({
        bones: {
            torso: { y: -0.4 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.88 + 0.12 * pulse, sy: 0.88 + 0.12 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ upperArmL: { rot: -112 }, lowerArmL: { rot: -44 }, weapon: { rot: 26 }, upperArmR: { rot: -18 - 4 * pulse }, lowerArmR: { rot: 24 } }),
            side: { upperArmL: { rot: 124 }, lowerArmL: { rot: 36 }, weapon: { rot: 24 }, upperArmR: { rot: 26 }, lowerArmR: { rot: 30 } },
        },
        effects: { venom: 0.4 + 0.6 * pulse, drip: 0.5 + 0.5 * pulse, gleam: pulse },
    }, ponytail(3 * pulse, -12 * pulse, 0.12 * pulse))
}

const poses: Record<string, Pose> = {
    idle_0: lizwan(idlePose(0, 0, guard.views), { effects: { gleam: 0 } }),
    idle_1: lizwan(idlePose(0.8, 0, guard.views), { effects: { gleam: 0.5 } }),

    // First strike (the LPC thrust row): the dagger draws back along the hip, coils, then snaps out in a stab.
    atk1_ready: lizwan(guard),
    atk1_draw: lizwan({
        views: {
            ...frontBack({ pelvis: { x: 0.8 }, torso: { rot: 2 }, upperArmL: { rot: 32 }, lowerArmL: { rot: 66 }, weapon: { rot: 58 }, upperArmR: { rot: -22 }, lowerArmR: { rot: -18 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 6 }, thighL: { rot: 8 }, thighR: { rot: -10 }, upperArmL: { rot: -38 }, lowerArmL: { rot: 92 }, weapon: { rot: 30 }, upperArmR: { rot: 28 }, lowerArmR: { rot: 28 } },
        },
        effects: { gleam: 0.5 },
    }),
    atk1_coil: lizwan({
        views: {
            ...frontBack({ pelvis: { x: 1.2 }, torso: { rot: 3, y: 0.4 }, upperArmL: { rot: 40 }, lowerArmL: { rot: 80 }, weapon: { rot: 62 }, upperArmR: { rot: -28 }, lowerArmR: { rot: -22 } }),
            side: {
                pelvis: { x: 1.6 },
                torso: { rot: 9 },
                thighL: { rot: 16 },
                shinL: { rot: -10 },
                thighR: { rot: -12 },
                shinR: { rot: -10 },
                upperArmL: { rot: -48 },
                lowerArmL: { rot: 104 },
                weapon: { rot: 34 },
                upperArmR: { rot: 34 },
                lowerArmR: { rot: 28 },
            },
        },
        effects: { gleam: 1 },
    }),
    atk1_stab: lizwan({
        views: {
            front: { pelvis: { x: -0.6 }, torso: { y: 0.8 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -6 }, weapon: { rot: 6, sy: 0.75 }, upperArmR: { rot: 24 }, lowerArmR: { rot: -10 } },
            back: { pelvis: { x: -0.6 }, torso: { y: -0.8 }, upperArmL: { rot: -158 }, lowerArmL: { rot: 4 }, weapon: { rot: 4, sy: 0.75 }, upperArmR: { rot: 24 }, lowerArmR: { rot: -10 } },
            side: {
                pelvis: { x: -1.2 },
                torso: { rot: -10 },
                thighL: { rot: 26 },
                shinL: { rot: -4 },
                thighR: { rot: -22 },
                shinR: { rot: -14 },
                upperArmL: { rot: 64 },
                lowerArmL: { rot: 14 },
                weapon: { rot: 4 },
                upperArmR: { rot: -28 },
                lowerArmR: { rot: 6 },
            },
        },
        effects: { thrust: 1, gleam: 0.5 },
    }),
    atk1_follow: lizwan({
        views: {
            front: { pelvis: { x: -0.5 }, torso: { y: 0.6 }, upperArmL: { rot: -26 }, lowerArmL: { rot: -10 }, weapon: { rot: 14, sy: 0.85 }, upperArmR: { rot: 20 }, lowerArmR: { rot: -8 } },
            back: { pelvis: { x: -0.5 }, torso: { y: -0.6 }, upperArmL: { rot: -146 }, lowerArmL: { rot: 2 }, weapon: { rot: 10, sy: 0.85 }, upperArmR: { rot: 20 }, lowerArmR: { rot: -8 } },
            side: { pelvis: { x: -1 }, torso: { rot: -8 }, thighL: { rot: 22 }, shinL: { rot: -4 }, thighR: { rot: -18 }, shinR: { rot: -12 }, upperArmL: { rot: 50 }, lowerArmL: { rot: 18 }, weapon: { rot: 10 }, upperArmR: { rot: -22 }, lowerArmR: { rot: 6 } },
        },
        effects: { thrust: 0.4 },
    }),
    atk1_recover: lizwan(guard, {
        views: {
            ...frontBack({ pelvis: { x: -0.3 } }),
            side: { pelvis: { x: -0.5 }, torso: { rot: -3 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (the LPC slash row): the arm cocks high, then the dagger rips across with a pale trail.
    atk2_ready: lizwan(guard),
    atk2_raise: lizwan({
        views: {
            ...frontBack({ pelvis: { x: 0.8 }, torso: { rot: 3, y: -0.4 }, upperArmL: { rot: 104 }, lowerArmL: { rot: 30 }, weapon: { rot: 0 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 10 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, thighL: { rot: 12 }, thighR: { rot: -10 }, shinR: { rot: -6 }, upperArmL: { rot: -128 }, lowerArmL: { rot: -24 }, weapon: { rot: -10 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 20 } },
        },
        effects: { gleam: 0.6 },
    }),
    atk2_cock: lizwan({
        views: {
            ...frontBack({ pelvis: { x: 1.2 }, torso: { rot: 4, y: -0.6 }, upperArmL: { rot: 124 }, lowerArmL: { rot: 38 }, weapon: { rot: 4 }, upperArmR: { rot: -18 }, lowerArmR: { rot: 12 } }),
            side: {
                pelvis: { x: 1.6 },
                torso: { rot: 10 },
                thighL: { rot: 16 },
                shinL: { rot: -8 },
                thighR: { rot: -12 },
                shinR: { rot: -8 },
                upperArmL: { rot: -150 },
                lowerArmL: { rot: -26 },
                weapon: { rot: -12 },
                upperArmR: { rot: 26 },
                lowerArmR: { rot: 24 },
            },
        },
        effects: { gleam: 1 },
    }),
    atk2_cut: lizwan({
        views: {
            ...frontBack({ pelvis: { x: -1.2 }, torso: { rot: -5, y: 0.6 }, upperArmL: { rot: -62 }, lowerArmL: { rot: -24 }, weapon: { rot: -6 }, upperArmR: { rot: 18 }, lowerArmR: { rot: -10 } }),
            side: {
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                thighL: { rot: 24 },
                shinL: { rot: -6 },
                thighR: { rot: -22 },
                shinR: { rot: -12 },
                upperArmL: { rot: 58 },
                lowerArmL: { rot: 2 },
                weapon: { rot: 0 },
                upperArmR: { rot: -24 },
                lowerArmR: { rot: 8 },
            },
        },
        effects: { slash: 1, gleam: 0.4 },
    }),
    atk2_recover: lizwan({
        views: {
            ...frontBack({ pelvis: { x: -0.4 }, torso: { rot: -2 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -26 }, weapon: { rot: 40 }, upperArmR: { rot: 6 }, lowerArmR: { rot: 2 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -6 }, thighL: { rot: 12 }, thighR: { rot: -12 }, upperArmL: { rot: 26 }, lowerArmL: { rot: 14 }, weapon: { rot: 14 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 10 } },
        },
        effects: { slash: 0.4 },
    }),
}

/**
 * Ponytail per pose: it settles in the idle, swings forward on the anticipation, whips back on the
 * impact and falls back on the follow-through.
 */
const PONYTAIL_SWING: Record<string, Pose> = {
    idle_0: ponytail(0, 0),
    idle_1: ponytail(2, -3),
    atk1_ready: ponytail(0, -2),
    atk1_draw: ponytail(4, 6),
    atk1_coil: ponytail(6, 10),
    atk1_stab: ponytail(-10, -26, 0.15),
    atk1_follow: ponytail(-6, -16, 0.08),
    atk1_recover: ponytail(-2, -6),
    atk2_ready: ponytail(0, -2),
    atk2_raise: ponytail(-5, 6),
    atk2_cock: ponytail(-8, 10),
    atk2_cut: ponytail(14, -24, 0.1),
    atk2_recover: ponytail(6, -10),
}
for (const [name, swing] of Object.entries(PONYTAIL_SWING)) poses[name] = layerPoses(poses[name], swing)

// Lunges with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = venom(index)

export const LIZWAN_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of lizwan.png (LPC, the same reference as the zombie): the stab
 * spans 8 ticks and the cut 6, both landing on tick 5. The poison channel keeps the standard loop.
 */
export const LIZWAN_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_stab", hold: 2, impact: true },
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
            { pose: "atk2_cut", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const LIZWAN_SKIN: SkinDef = {
    name: "lizwan",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // The ponytail hangs behind the body (only a lock beside the neck shows); the capelet covers the shoulders, the hair frames the face.
        front: ["f-shadow", "f-venom", "f-ponytail", ...legs("f"), "f-pelvis", "f-torso", ...armR("f"), "f-upperarm-l", "f-cape", "f-hair-back", "f-head", "f-hair", ...daggerArm("f"), "f-slash", "f-thrust"],
        // Facing away: what happens in front of Lizwan is behind him on screen; the ponytail falls over the capelet.
        back: ["b-shadow", "b-slash", "b-thrust", "b-venom", "b-dagger", "b-gleam", "b-drip", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-l", "b-forearm-l", "b-hand-l", ...armR("b"), "b-cape", "b-head", "b-hair", "b-ponytail"],
        // Far arm and far leg behind the body, the ponytail over the capelet behind the head, dagger arm in front.
        side: [
            "s-shadow",
            "s-venom",
            ...armR("s"),
            "s-boot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-boot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-upperarm-l",
            "s-cape",
            "s-ponytail",
            "s-head",
            "s-hair",
            ...daggerArm("s"),
            "s-slash",
            "s-thrust",
        ],
    },
    outline: { color: "#130d14", alphaThreshold: 150 },
    palette: {
        outline: "#130d14",
        hair: "#e3e8ef",
        hairDark: "#8d97a8",
        ribbon: "#2f8136",
        cape: "#1f6e33",
        tunic: "#22282a",
        tunicDark: "#101418",
        belt: "#281820",
        buckle: "#a8c4b1",
        skin: "#f9d5ba",
        skinDark: "#e4a47c",
        eye: "#64a42c",
        steel: "#f2f7f8",
        handle: "#723e2a",
        venom: "#84ec50",
    },
    clips: LIZWAN_CLIPS,
    // Without a hood the head sits lower: the crop starts lower than before so less empty space shows
    // above the white hair, and stays wide enough that the capelet leaves the bottom corners clear.
    portrait: { crop: { x: 16, y: 11, size: 32 } },
}
