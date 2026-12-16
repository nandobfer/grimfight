/**
 * Laherce skin, rig and clips (GRI-49): the elven archer of laherce.png on the humanoid rig, with a
 * longbow on a `weapon` bone in the near hand. Keeps her identity (tall bright green ponytail,
 * pointed ears, tan skin, green camo vest, green gloves, dark green trousers and boots, light wooden
 * longbow with red-fletched arrows) with the rig's contour and 3/4 perspective. Art lives in
 * ./parts/*.svg.
 *
 * Movement: a light, agile walk. Both attacks are bow shots that keep the timing of the LPC shoot
 * row they replace (`lpcTimingReference(LPC_SHOOT_ATTACK_ROWS)`): the arrow leaves on the same fraction of the
 * animation. The first is an aimed shot (nock, raise, draw, hold, release); the second a quick
 * crouched shot with a canted bow and a recoil hop. The legacy sheet has no casting row, so the
 * focus loop keeps the standard SVG cycle.
 *
 * Bow states are pose effects: `rest`, `half` and `draw` pick the string (and arrow) of the side
 * view, `nocked` the arrow seen end-on in the front and back views, `release` the flash of the
 * shot and `focus` the channel ring.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** A slim build (shoulders a pixel narrower); the longbow is held in the near (`L`) hand. */
export const LAHERCE_RIG = armedRig(proportionedHumanoidRig("humanoid-laherce", { shoulder: -1 }), "handL")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-focus`, bone: "fxAura", view, layer: "fx", effect: "focus" },
        { id: `${p}-flash`, bone: "weapon", view, layer: "fx", effect: "release" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-quiver`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-bow`, bone: "weapon", view, layer: "body" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-arrow", bone: "weapon", view: "front", layer: "body", effect: "nocked" },
    { id: "f-hair-back", bone: "head", view: "front", layer: "body" },
    { id: "f-head", bone: "head", view: "front", layer: "body" },
    { id: "f-hair", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    { id: "b-arrow", bone: "weapon", view: "back", layer: "body", effect: "nocked" },
    { id: "b-hair", bone: "head", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-string-rest", bone: "weapon", view: "side", layer: "body", effect: "rest" },
    { id: "s-string-half", bone: "weapon", view: "side", layer: "body", effect: "half" },
    { id: "s-string-draw", bone: "weapon", view: "side", layer: "body", effect: "draw" },
    { id: "s-arrow-half", bone: "weapon", view: "side", layer: "body", effect: "half" },
    { id: "s-arrow", bone: "weapon", view: "side", layer: "body", effect: "draw" },
    { id: "s-hair-back", bone: "head", view: "side", layer: "body" },
    { id: "s-head", bone: "head", view: "side", layer: "body" },
    { id: "s-hair", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-boot-l`, `${p}-boot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

/**
 * Both arms of one view. The bow keeps its own angle on screen (`tilt`, 0 = upright) whatever the
 * arm does: the wrist turns back by the rotations above it (torso, upper arm and forearm).
 */
function arms(upperL: number, lowerL: number, upperR: number, lowerR: number, tilt = 0, torso = 0): BonePoseMap {
    return {
        upperArmL: { rot: upperL },
        lowerArmL: { rot: lowerL },
        weapon: { rot: tilt - torso - upperL - lowerL },
        upperArmR: { rot: upperR },
        lowerArmR: { rot: lowerR },
    }
}

/** String at rest and no arrow: every pose starts from it, a drawing pose overrides it. */
const restingBow: Pose = { effects: { rest: 1, half: 0, draw: 0, nocked: 0, release: 0, focus: 0 } }
const halfDrawn = { rest: 0, half: 1, draw: 0, nocked: 1 }
const fullDrawn = { rest: 0, half: 0, draw: 1, nocked: 1 }

function laherce(...layers: Pose[]): Pose {
    return layerPoses(restingBow, ...layers)
}

/** Ready stance: the bow hangs upright in the near hand, the draw hand relaxed. */
const guard: Pose = {
    views: {
        front: arms(4, -6, -4, 6),
        back: arms(4, -6, -4, 6),
        side: arms(8, 14, -6, 10, -4),
    },
}

/** Light, quick steps: a fair stride, little bounce, the bow kept close. */
export const LAHERCE_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 26,
    knee: 30,
    bob: 0.9,
    lean: -4,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 1.5,
    lift: 1.6,
    glow: 0,
}

/**
 * The bow hand bends a little more while walking; the bow mostly stays upright as the arm swings.
 * Her light step only rises from the rest height (the shared bob also sinks below it) and the side
 * soles stay flat, so no boot crosses the ground line.
 */
function walk(index: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    const sideUpper = -LAHERCE_WALK_STYLE.armSwing * swing + 4
    return plantFeet(laherce(walkPose(index, WALK_FRAMES, LAHERCE_WALK_STYLE), {
        bones: { pelvis: { y: -0.5 * LAHERCE_WALK_STYLE.bob } },
        views: {
            side: { lowerArmL: { rot: 10 }, weapon: { rot: -0.7 * (sideUpper + 20) } },
            front: { weapon: { rot: -0.5 * (4 + LAHERCE_WALK_STYLE.frontArmSwing * swing - 6) } },
            back: { weapon: { rot: -0.5 * (4 - LAHERCE_WALK_STYLE.frontArmSwing * swing - 6) } },
        },
    }))
}

/** Focus: the bow drawn and held steady while the green ring gathers around her. */
function focus(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return laherce({
        bones: {
            torso: { y: -0.4 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.88 + 0.14 * pulse, sy: 0.88 + 0.14 * pulse },
        },
        views: {
            front: arms(-40, -58, 34, 78),
            back: arms(-60, -80, 56, 86),
            side: { ...arms(88, 2, 120, -205, -2, -3), torso: { rot: -3 } },
        },
        effects: { ...fullDrawn, focus: 0.45 + 0.55 * pulse },
    })
}

/**
 * Hips lowered by `depth`. Facing the camera the legs fold under her (the shins rise by the same
 * amount), so the boots stay on the ground line; the side view bends the knees in each pose.
 */
function crouch(depth: number): Pose {
    const folded: BonePoseMap = { shinL: { y: -depth }, shinR: { y: -depth } }
    return { bones: { pelvis: { y: depth } }, views: { front: folded, back: folded } }
}

const poses: Record<string, Pose> = {
    idle_0: laherce(idlePose(0, 0, guard.views)),
    idle_1: laherce(idlePose(1, 0, guard.views)),

    // First attack: an aimed shot. Nock, raise, draw, hold the aim, then the arrow leaves and the draw hand flies back.
    atk1_ready: laherce(guard),
    atk1_nock: laherce({
        views: {
            front: arms(-10, -30, -10, 10),
            back: arms(-20, -40, 10, 20),
            side: { ...arms(36, 24, -40, -50, -6, 3), torso: { rot: 3 } },
        },
    }),
    atk1_raise: laherce({
        views: {
            front: arms(-30, -50, 20, 50),
            back: arms(-48, -70, 40, 60),
            side: { ...arms(74, 10, 100, -150, -2, -2), torso: { rot: -2 } },
        },
        effects: { nocked: 1 },
    }),
    atk1_half: laherce({
        views: {
            front: { ...arms(-38, -56, 30, 70), torso: { y: -0.3 } },
            back: { ...arms(-56, -76, 50, 80), torso: { y: -0.3 } },
            side: { ...arms(86, 4, 110, -170, 0, -3), torso: { rot: -3 } },
        },
        effects: halfDrawn,
    }),
    atk1_full: laherce({
        views: {
            front: { ...arms(-40, -58, 34, 78), torso: { y: -0.5 } },
            back: { ...arms(-60, -80, 56, 86), torso: { y: -0.5 } },
            side: { ...arms(90, 2, 120, -205, 0, -4), torso: { rot: -4 }, pelvis: { x: 0.6 } },
        },
        effects: fullDrawn,
    }),
    atk1_release: laherce({
        views: {
            front: { ...arms(-42, -58, -10, 40), torso: { y: 0.3 } },
            back: { ...arms(-62, -80, -10, 40), torso: { y: 0.3 } },
            side: { ...arms(92, 2, 60, -120, 0, -4), torso: { rot: -4 }, pelvis: { x: 0.9 } },
        },
        effects: { release: 1 },
    }),
    atk1_follow: laherce({
        views: {
            front: arms(-30, -46, -16, 20),
            back: arms(-46, -66, -16, 20),
            side: { ...arms(84, 4, 10, -60, 0, -2), torso: { rot: -2 }, pelvis: { x: 0.5 } },
        },
        effects: { release: 0.4 },
    }),
    atk1_recover: laherce({
        views: {
            front: arms(-6, -16, -6, 8),
            back: arms(-6, -16, -6, 8),
            side: arms(40, 16, -4, 8, -4),
        },
    }),

    // Second attack: a quick shot. She drops into a crouch, snaps the canted bow up and hops back on the release.
    atk2_ready: laherce(guard),
    atk2_crouch: laherce(crouch(0.5), {
        views: {
            front: { ...arms(-14, -30, -10, 10, -10), torso: { y: 0.6 } },
            back: { ...arms(-20, -40, 10, 20, -10), torso: { y: 0.6 } },
            side: { ...arms(40, 30, -30, -40, -20, -8), torso: { rot: -8 }, thighL: { rot: 18 }, shinL: { rot: -14 }, thighR: { rot: -14 }, shinR: { rot: -10 } },
        },
    }),
    atk2_snap: laherce(crouch(0.5), {
        views: {
            front: { ...arms(-36, -56, 30, 70, -20), torso: { y: 0.4 } },
            back: { ...arms(-56, -76, 50, 80, -20), torso: { y: 0.4 } },
            side: { ...arms(80, 6, 110, -170, -24, -8), torso: { rot: -8 }, thighL: { rot: 18 }, shinL: { rot: -14 }, thighR: { rot: -14 }, shinR: { rot: -10 } },
        },
        effects: halfDrawn,
    }),
    atk2_aim: laherce(crouch(0.5), {
        views: {
            front: { ...arms(-40, -58, 34, 78, -22), torso: { y: 0.4 } },
            back: { ...arms(-60, -80, 56, 86, -22), torso: { y: 0.4 } },
            side: { ...arms(84, 4, 120, -205, -26, -7), torso: { rot: -7 }, thighL: { rot: 18 }, shinL: { rot: -14 }, thighR: { rot: -14 }, shinR: { rot: -10 } },
        },
        effects: fullDrawn,
    }),
    atk2_loose: laherce(crouch(0.4), {
        views: {
            front: { ...arms(-42, -58, -14, 30, -22), torso: { y: -0.4 } },
            back: { ...arms(-62, -80, -14, 30, -22), torso: { y: -0.4 } },
            side: { ...arms(86, 4, 50, -140, -26, -3), torso: { rot: -3 }, pelvis: { x: 1.4 }, thighL: { rot: 10 }, thighR: { rot: -20 }, shinR: { rot: -8 } },
        },
        effects: { release: 1 },
    }),
    atk2_hop: laherce(crouch(0.3), {
        views: {
            front: arms(-26, -44, -12, 16, -10),
            back: arms(-44, -64, -12, 16, -10),
            side: { ...arms(70, 10, 20, -60, -14, -2), torso: { rot: -2 }, pelvis: { x: 1 }, thighL: { rot: 8 }, thighR: { rot: -14 } },
        },
        effects: { release: 0.35 },
    }),
    atk2_recover: laherce({
        views: {
            front: arms(-4, -14, -6, 8),
            back: arms(-4, -14, -6, 8),
            side: { ...arms(30, 16, -6, 8, -4), pelvis: { x: 0.4 } },
        },
    }),
}

// Crouches and recoil steps use wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = focus(index)

export const LAHERCE_POSES: PoseLibrary = poses

/**
 * Loop lengths of laherce.png (LPC) and the impact moment of its shoot row for both attacks: 13
 * ticks, the arrow leaving on the ninth. LPC sheets have no casting row, so the focus keeps the
 * standard loop.
 */
export const LAHERCE_CLIPS: readonly ClipDef[] = [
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
        frameRate: 13,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_nock", hold: 2 },
            { pose: "atk1_raise" },
            { pose: "atk1_half", hold: 2 },
            { pose: "atk1_full", hold: 2 },
            { pose: "atk1_release", hold: 2, impact: true },
            { pose: "atk1_follow", hold: 2 },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 13,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_crouch", hold: 2 },
            { pose: "atk2_snap", hold: 2 },
            { pose: "atk2_aim", hold: 3 },
            { pose: "atk2_loose", hold: 2, impact: true },
            { pose: "atk2_hop", hold: 2 },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

const bowArm = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-bow`]

export const LAHERCE_SKIN: SkinDef = {
    name: "laherce",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-focus", "f-quiver", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-hair", ...bowArm("f"), "f-arrow", "f-hand-l", ...armR("f"), "f-flash"],
        // Facing away: the bow is raised over her back, the shot leaves above her.
        back: ["b-shadow", "b-focus", ...legs("b"), "b-pelvis", "b-torso", ...armR("b"), "b-hair", "b-quiver", ...bowArm("b"), "b-arrow", "b-hand-l", "b-flash"],
        // Far (draw) arm and far leg behind the body; bow arm, bow and strings in front.
        side: [
            "s-shadow",
            "s-focus",
            "s-quiver",
            "s-hair-back",
            ...armR("s"),
            "s-boot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-boot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            "s-hair",
            "s-upperarm-l",
            "s-forearm-l",
            "s-bow",
            "s-string-rest",
            "s-string-half",
            "s-string-draw",
            "s-arrow-half",
            "s-arrow",
            "s-hand-l",
            "s-flash",
        ],
    },
    outline: { color: "#08140c", alphaThreshold: 150 },
    palette: {
        outline: "#08140c",
        hairLight: "#8af276",
        hair: "#2ab434",
        hairDark: "#0b5e18",
        skin: "#dba472",
        skinDark: "#93592f",
        vest: "#2c6030",
        camo: "#5fa24c",
        glove: "#5aae48",
        pants: "#1f3f2a",
        boot: "#132a1b",
        belt: "#5a3a1e",
        wood: "#b47a42",
        string: "#f2ead8",
        fletch: "#cc4a3e",
        focus: "#7ee06a",
    },
    clips: LAHERCE_CLIPS,
}
