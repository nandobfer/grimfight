/**
 * Demonic skin, rig and clips (GRI-46): the second monster from the rig and the first one with wings
 * and a class that attacks with other LPC rows than the default thrust and slash. Keeps the identity
 * of demonic.png (green hide, black horns, cyan eyes, dark bat wings, bare muscular body, no weapon)
 * on a broad-shouldered build with a pair of wings on the back (`wingedRig`).
 *
 * The legacy class throws both of its attacks from the LPC shooting row, so both attacks keep that
 * row's timing (`lpcTimingReference(LPC_SHOOT_ATTACK_ROWS)`): 13 ticks with the impact on tick 9.
 * The first attack is a one-handed throw of the ember; the second gathers a fireball overhead with
 * both hands and hurls it. Medium weight: the pelvis shifts back on the wind-up and forward on the
 * release, and the wings open before the throw and fold on it.
 */
import { proportionedHumanoidRig, wingedRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const DEMONIC_RIG = wingedRig(
    proportionedHumanoidRig("humanoid-demonic", {
        shoulder: 1.5,
        hip: 0.5,
        headDrop: 1,
        arm: 0.5,
    }),
    {
        front: { wingL: { x: 28, y: 32 }, wingR: { x: 36, y: 32 } },
        back: { wingL: { x: 28, y: 32 }, wingR: { x: 36, y: 32 } },
        side: { wingL: { x: 36, y: 32 }, wingR: { x: 37, y: 31 } },
    }
)

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-infernal`, bone: "fxAura", view, layer: "fx", effect: "infernal" },
        { id: `${p}-ember`, bone: "handL", view, layer: "fx", effect: "ember" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-flare`, bone: "fxHand", view, layer: "fx", effect: "flare" },
        { id: `${p}-wing-l`, bone: "wingL", view, layer: "body" },
        { id: `${p}-wing-r`, bone: "wingR", view, layer: "body" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

/** Stance shared by every pose: a slight forward lean in profile and the chin down. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -3 }, head: { rot: -3 } },
    },
}

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Heavy arms held a little away from the body, claws loose. */
const guardArms: Pose = {
    views: {
        ...frontBack(frontArms(8, -8)),
        side: sideArms(10, -4, 12, 6),
    },
}

/**
 * Wings opening by `open` (degrees, negative folds them toward the body) plus a shared `sway`. From
 * the front and the back they spread wider; in profile they lift behind the back.
 */
function wings(open: number, sway = 0): Pose {
    const spread = 1 + open / 90
    return {
        views: {
            front: { wingL: { rot: open * 0.4 + sway, sx: spread }, wingR: { rot: -open * 0.4 + sway, sx: spread } },
            back: { wingL: { rot: -open * 0.3 + sway, sx: 1 + open / 60 }, wingR: { rot: open * 0.3 + sway, sx: 1 + open / 60 } },
            side: { wingL: { rot: -open + sway }, wingR: { rot: -open * 0.8 + sway } },
        },
    }
}

function demonic(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

function idle(breath: number): Pose {
    return demonic(guardArms, wings(4 * breath), {
        bones: { torso: { y: 0.8 * breath } },
        views: { ...frontBack({ head: { y: 0.3 * breath } }) },
    })
}

/** Firm, medium-weight stride: little bounce, the wings swaying against the step. */
export const DEMONIC_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 22,
    bob: 0.9,
    lean: -2,
    armSwing: 14,
    frontArmSwing: 5,
    pelvisSway: 3,
    lift: 1.2,
    glow: 0,
}

/** Extra lift of the stride (pixels) for the pelvis sway and the leg swing. */
const WALK_GROUND_CLEARANCE = 0.6

function walk(index: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    // The generic bob sinks the pelvis on contact and the swinging legs tip the claws: lift the stride
    // over the deepest sink plus the sway and keep the soles flat, so the claws stay above the ground line.
    return plantFeet(
        demonic(walkPose(index, WALK_FRAMES, DEMONIC_WALK_STYLE), wings(3 * Math.abs(swing), -2 * swing), {
            bones: { pelvis: { y: -DEMONIC_WALK_STYLE.bob / 2 - WALK_GROUND_CLEARANCE } },
        })
    )
}

/**
 * Ticks of each channel pose: the standard loop length (`CAST_FRAMES` ticks) with fewer distinct poses,
 * because the ring of fire covers much of the frame and every pose costs a large frame in the atlas.
 */
const CAST_HOLDS = [2, 2, 2, 1] as const

function castStartTick(index: number): number {
    return CAST_HOLDS.slice(0, index).reduce((sum, hold) => sum + hold, 0)
}

/** Infernal channel: both hands raised, the ember burning and the ring of fire turning around him. */
function channel(index: number): Pose {
    const tick = castStartTick(index)
    const pulse = loopPulse(tick, CAST_FRAMES)
    return demonic(wings(14 + 4 * pulse), {
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * tick, sx: 0.88 + 0.12 * pulse, sy: 0.88 + 0.12 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ ...frontArms(122 + 6 * pulse, 24), head: { rot: 0 } }),
            side: { ...sideArms(108 + 6 * pulse, 100 + 6 * pulse, 16, 12), torso: { rot: 4 }, head: { rot: 6 } },
        },
        effects: { infernal: 0.45 + 0.55 * pulse, ember: 0.5 + 0.5 * pulse },
    })
}

/** Where the two-handed fireball sits (fxHand offset per view): overhead between the hands. */
const OVERHEAD_ORB: Readonly<Record<RigView, BonePoseMap>> = {
    front: { fxHand: { y: -33 } },
    back: { fxHand: { y: -6 } },
    side: { fxHand: { x: 10, y: -23 } },
}

function orbAt(fraction: number, extra: Partial<Record<RigView, BonePoseMap>> = {}): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of ["front", "back", "side"] as const) {
        const offset = OVERHEAD_ORB[view].fxHand
        views[view] = { fxHand: { x: (offset.x ?? 0) * fraction, y: (offset.y ?? 0) * fraction }, ...extra[view] }
    }
    return { views }
}

/** Toward the camera the release flashes in front of the chest, larger, so the body does not hide it. */
const FRONT_FLARE: BonePoseMap = { fxHand: { y: -5, sx: 1.3, sy: 1.3 } }
const FRONT_FLARE_FADE: BonePoseMap = { fxHand: { y: -4, sx: 1.5, sy: 1.5 } }

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike: the near hand lights an ember, draws back over the shoulder and throws it forward.
    // The attacks start and settle on the first idle pose: the same frames, so the download stays small.
    atk1_ready: idle(0),
    atk1_coil: demonic(wings(6), {
        views: {
            front: { upperArmL: { rot: 110 }, lowerArmL: { rot: 40 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 }, torso: { y: -0.6 } },
            back: { upperArmL: { rot: 60 }, lowerArmL: { rot: 30 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 6 }, torso: { y: -0.6 } },
            side: { ...sideArms(-40, 20, -50, 10), torso: { rot: 6 }, head: { rot: 2 } },
        },
        effects: { ember: 0.55 },
    }),
    atk1_windup: demonic(wings(10), {
        views: {
            front: { upperArmL: { rot: 150 }, lowerArmL: { rot: 50 }, upperArmR: { rot: -14 }, lowerArmR: { rot: 10 }, torso: { y: -1 }, head: { rot: 4 } },
            back: { upperArmL: { rot: 90 }, lowerArmL: { rot: 40 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 8 }, torso: { y: -1 } },
            side: { ...sideArms(-70, 30, -60, 10), pelvis: { x: 1 }, torso: { rot: 9 }, head: { rot: 3 }, thighL: { rot: 8 }, thighR: { rot: -6 } },
        },
        effects: { ember: 1 },
    }),
    atk1_lunge: demonic(wings(4), {
        views: {
            front: { upperArmL: { rot: 120 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 6 }, torso: { y: 0.4 } },
            back: { upperArmL: { rot: 140 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 6 } },
            side: { ...sideArms(30, 10, -30, 6), pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 12 }, thighR: { rot: -10 } },
        },
        effects: { ember: 1 },
    }),
    atk1_throw: demonic(wings(-4), {
        views: {
            front: { upperArmL: { rot: 30 }, lowerArmL: { rot: -60 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 6 }, torso: { y: 1.2 }, ...FRONT_FLARE },
            back: { upperArmL: { rot: 168 }, lowerArmL: { rot: 6 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 6 }, torso: { y: -0.6 } },
            side: {
                ...sideArms(96, -20, 0, 8),
                pelvis: { x: -1.6 },
                torso: { rot: -12 },
                head: { rot: -4 },
                thighL: { rot: 18 },
                shinL: { rot: -4 },
                thighR: { rot: -14 },
                shinR: { rot: -6 },
            },
        },
        effects: { flare: 1 },
    }),
    atk1_follow: demonic(wings(-2), {
        views: {
            front: { upperArmL: { rot: 10 }, lowerArmL: { rot: -40 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 6 }, torso: { y: 0.8 }, ...FRONT_FLARE_FADE },
            back: { upperArmL: { rot: 140 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 6 } },
            side: { ...sideArms(70, -10, 10, 8), pelvis: { x: -1.2 }, torso: { rot: -9 }, thighL: { rot: 14 }, thighR: { rot: -10 } },
        },
        effects: { flare: 0.4 },
    }),
    atk1_recover: idle(0),

    // Second strike: both hands lift a fireball overhead, the wings spread, and he hurls it down.
    atk2_ready: idle(0),
    atk2_gather: demonic(
        wings(8),
        orbAt(0.85, {
            front: { ...frontArms(110, 40), torso: { y: -0.5 } },
            back: { ...frontArms(110, 40), torso: { y: -0.5 } },
            side: { ...sideArms(130, 120, 30, 30), torso: { rot: 4 } },
        }),
        { effects: { orb: 0.45 } }
    ),
    atk2_swell: demonic(
        wings(16),
        orbAt(1, {
            front: { ...frontArms(150, 50), torso: { y: -1 }, head: { y: -0.4 } },
            back: { ...frontArms(150, 50), torso: { y: -1 } },
            side: { ...sideArms(160, 150, 30, 30), pelvis: { x: 1 }, torso: { rot: 8 }, head: { rot: 6 }, thighL: { rot: 6 }, thighR: { rot: -6 } },
        }),
        { effects: { orb: 1 } }
    ),
    atk2_drop: demonic(
        wings(6),
        {
            views: {
                front: { ...frontArms(100, 20), fxHand: { y: -20 } },
                back: { ...frontArms(160, 20), fxHand: { y: -8 } },
                side: { ...sideArms(125, 118, 10, 10), fxHand: { x: 3, y: -12 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
            },
        },
        { effects: { orb: 1 } }
    ),
    atk2_hurl: demonic(wings(-4), {
        views: {
            front: { ...frontArms(-14, -36), torso: { y: 1.2 }, ...FRONT_FLARE },
            back: { ...frontArms(165, 8), torso: { y: -0.6 } },
            side: { ...sideArms(92, 86, 2, 2), pelvis: { x: -1.4 }, torso: { rot: -12 }, head: { rot: -4 }, thighL: { rot: 16 }, shinL: { rot: -4 }, thighR: { rot: -12 }, shinR: { rot: -6 } },
        },
        effects: { flare: 1 },
    }),
    atk2_follow: demonic(wings(-2), {
        views: {
            front: { ...frontArms(-4, -26), torso: { y: 0.8 }, ...FRONT_FLARE_FADE },
            back: frontArms(140, 10),
            side: { ...sideArms(70, 62, 8, 8), pelvis: { x: -1 }, torso: { rot: -8 }, thighL: { rot: 12 }, thighR: { rot: -10 } },
        },
        effects: { flare: 0.4 },
    }),
    atk2_recover: idle(0),
}

// Throws step into a wide stance: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_HOLDS.length; index++) poses[`cast_${index}`] = channel(index)

export const DEMONIC_POSES: PoseLibrary = poses

/**
 * Loop lengths of demonic.png (LPC) and the impact of its shooting row for both attacks: 13 ticks,
 * landing on the ninth (at least two ticks of wind-up before it, then a follow-through). LPC sheets
 * have no casting row, so the channel keeps the standard loop.
 */
export const DEMONIC_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_coil", hold: 2 },
            { pose: "atk1_windup", hold: 3 },
            { pose: "atk1_lunge", hold: 2 },
            { pose: "atk1_throw", hold: 2, impact: true },
            { pose: "atk1_follow", hold: 2 },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 13,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_gather", hold: 2 },
            { pose: "atk2_swell", hold: 3 },
            { pose: "atk2_drop", hold: 2 },
            { pose: "atk2_hurl", hold: 2, impact: true },
            { pose: "atk2_follow", hold: 2 },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: CAST_HOLDS.map((hold, index) => ({ pose: `cast_${index}`, hold })),
    },
]

export const DEMONIC_SKIN: SkinDef = {
    name: "demonic",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-infernal", "f-wing-l", "f-wing-r", ...legs("f"), "f-pelvis", "f-torso", "f-head", ...armL("f"), ...armR("f"), "f-ember", "f-orb", "f-flare"],
        // Facing away: the throw goes away from the camera, so its flare is behind him; the folded wings cover his back.
        back: ["b-shadow", "b-flare", "b-infernal", ...legs("b"), "b-pelvis", "b-torso", "b-head", ...armL("b"), ...armR("b"), "b-wing-l", "b-wing-r", "b-ember", "b-orb"],
        side: [
            "s-shadow",
            "s-infernal",
            "s-wing-r",
            ...armR("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-wing-l",
            "s-head",
            ...armL("s"),
            "s-ember",
            "s-orb",
            "s-flare",
        ],
    },
    outline: { color: "#011708", alphaThreshold: 150 },
    palette: {
        outline: "#011708",
        skinLight: "#6aae5e",
        skin: "#508a48",
        skinDark: "#2f6a26",
        wing: "#255e1d",
        wingDark: "#06410e",
        horn: "#101414",
        eye: "#57cee4",
        fire: "#fbbf24",
        flame: "#ea580c",
    },
    clips: DEMONIC_CLIPS,
}
