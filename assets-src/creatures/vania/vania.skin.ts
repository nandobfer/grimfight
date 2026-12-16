/**
 * Vania skin, rig and clips (GRI-58): a crossbow sharpshooter on the humanoid rig with a `weapon`
 * bone in the near hand. Keeps the identity of vania.png (dark skin, white-silver upswept hair with
 * a high ponytail, blue eyes, black leather outfit with a red-brown belt and strap, red-brown
 * crossbow with a silver bolt) with the rig's contour and 3/4 perspective. Art lives in ./parts/*.svg.
 *
 * Movement: a light, quick walk with the crossbow carried low. Both attacks raise the crossbow,
 * aim and hold still (the anticipation), then the string snaps on the impact tick and the stock
 * kicks back (the follow-through). The class plays one LPC row (the thrust row) for both attacks,
 * so both clips land at that row's impact moment (`VANIA_ATTACK_ROW`).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Base humanoid proportions; the crossbow is held in the near (`L`) hand. */
export const VANIA_RIG = armedRig(proportionedHumanoidRig("humanoid-vania", {}), "handL")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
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
        { id: `${p}-crossbow`, bone: "weapon", view, layer: "body" },
        // The loaded bolt: hidden once it leaves (the game fires the arrow on the impact tick).
        { id: `${p}-bolt`, bone: "weapon", view, layer: "body", effect: "bolt" },
        { id: `${p}-glint`, bone: "weapon", view, layer: "fx", effect: "glint" },
        { id: `${p}-snap`, bone: "weapon", view, layer: "fx", effect: "snap" },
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
const crossbow = (p: string) => [`${p}-crossbow`, `${p}-bolt`, `${p}-glint`]

export const VANIA_SKIN_PARTS = parts

// --- Poses -------------------------------------------------------------------------------------

/** Same bone changes in the front and back views (the back reuses the front limbs). */
function frontBack(front: BonePoseMap, back: BonePoseMap = front): { front: BonePoseMap; back: BonePoseMap } {
    return { front, back }
}

/** Resting carry: the crossbow held low and pointed at the ground ahead, the other arm relaxed. */
const carry: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 2 }, lowerArmL: { rot: -14 }, weapon: { rot: -28 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 6 } }),
        side: { upperArmL: { rot: 14 }, lowerArmL: { rot: 30 }, weapon: { rot: 24 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 } },
    },
    effects: { bolt: 1 },
}

/**
 * Aiming: both hands hold the crossbow level at the shoulder and point it at the target. Toward or
 * away from the camera the stock is foreshortened.
 */
function aim(extra: { lift?: number; lean?: number; kick?: number } = {}): Pose {
    const lift = extra.lift ?? 0
    const lean = extra.lean ?? 0
    const kick = extra.kick ?? 0
    return {
        views: {
            front: {
                torso: { y: lean * 0.3 },
                upperArmL: { rot: -30 - lift },
                lowerArmL: { rot: -78 },
                weapon: { rot: 108 + lift + kick, sy: 0.5 },
                upperArmR: { rot: 34 + lift },
                lowerArmR: { rot: 64 },
            },
            // Seen from behind, the crossbow rises past the near shoulder so it still reads.
            back: {
                torso: { y: -lean * 0.3 },
                upperArmL: { rot: 20 - lift },
                lowerArmL: { rot: -96 },
                weapon: { rot: -119 + lift + kick, sy: 0.75 },
                upperArmR: { rot: 40 + lift },
                lowerArmR: { rot: 70 },
            },
            side: {
                torso: { rot: -3 + lean },
                head: { rot: 2 },
                upperArmL: { rot: 78 + lift },
                lowerArmL: { rot: 8 },
                weapon: { rot: 4 - kick },
                upperArmR: { rot: 56 + lift },
                lowerArmR: { rot: 36 },
            },
        },
    }
}

/** Halfway from the carry to the aim (the crossbow swings up). */
const raise: Pose = {
    views: {
        ...frontBack(
            { upperArmL: { rot: -14 }, lowerArmL: { rot: -44 }, weapon: { rot: 40, sy: 0.8 }, upperArmR: { rot: 16 }, lowerArmR: { rot: 30 } },
            { upperArmL: { rot: -14 }, lowerArmL: { rot: -44 }, weapon: { rot: -10, sy: 0.8 }, upperArmR: { rot: 16 }, lowerArmR: { rot: 30 } }
        ),
        side: { torso: { rot: -1 }, upperArmL: { rot: 46 }, lowerArmL: { rot: 24 }, weapon: { rot: 14 }, upperArmR: { rot: 26 }, lowerArmR: { rot: 30 } },
    },
}

/** Quick, light walk: shorter stride, small bounce, the crossbow kept low in the carry. */
export const VANIA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 24,
    knee: 30,
    bob: 1.1,
    lean: -4,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 2.5,
    lift: 1.8,
    glow: 0,
}

/** The crossbow hand keeps its grip while walking: forearm and crossbow stay in the carry angle. */
const walkGrip: Pose = {
    views: {
        ...frontBack({ lowerArmL: { rot: -8 }, weapon: { rot: -28 } }),
        side: { lowerArmL: { rot: 20 }, weapon: { rot: 24 } },
    },
    effects: { bolt: 1 },
}

function walk(index: number): Pose {
    return layerPoses(walkPose(index, WALK_FRAMES, VANIA_WALK_STYLE), walkGrip)
}

/** Wide, lowered stance of the second shot: weight on the front leg, the pelvis dropped. */
const kneelStance: Pose = {
    bones: { pelvis: { y: 1 } },
    views: {
        ...frontBack({ thighL: { rot: 6 }, thighR: { rot: -6 } }),
        side: { thighL: { rot: 22 }, shinL: { rot: -10 }, thighR: { rot: -18 }, shinR: { rot: -6 } },
    },
}

/** Reload loop (the casting contract): the crossbow upright before the chest, the far hand cocking the string. */
function reload(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return {
        bones: { torso: { y: -0.4 * pulse } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -60 }, weapon: { rot: 160 }, upperArmR: { rot: 20 + 6 * pulse }, lowerArmR: { rot: 70 - 14 * pulse } },
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -60 }, weapon: { rot: 160 }, upperArmR: { rot: 20 + 6 * pulse }, lowerArmR: { rot: 70 - 14 * pulse } }
            ),
            side: { torso: { rot: -2 }, upperArmL: { rot: 34 }, lowerArmL: { rot: 64 }, weapon: { rot: 74 }, upperArmR: { rot: 30 + 8 * pulse }, lowerArmR: { rot: 46 - 10 * pulse } },
        },
        effects: { bolt: pulse > 0.5 ? 1 : 0, glint: pulse > 0.85 ? 1 : 0 },
    }
}

const poses: Record<string, Pose> = {
    idle_0: layerPoses(idlePose(0, 0, carry.views), { effects: { bolt: 1, glint: 0 } }),
    idle_1: layerPoses(idlePose(1, 0, carry.views), { effects: { bolt: 1, glint: 0.6 } }),

    // First shot, standing: raise, aim and hold still, the string snaps and the stock kicks up.
    atk1_ready: carry,
    atk1_raise: layerPoses(raise, { effects: { bolt: 1 } }),
    atk1_aim: layerPoses(aim(), { effects: { bolt: 1, glint: 0.5 } }),
    atk1_steady: layerPoses(aim({ lean: 1 }), { effects: { bolt: 1, glint: 1 } }),
    atk1_shot: layerPoses(aim({ lean: 2.5, kick: 10, lift: 6 }), { effects: { bolt: 0, snap: 1 } }),
    atk1_recoil: layerPoses(aim({ lean: 1.5, kick: 4, lift: 10 }), { effects: { bolt: 0, snap: 0.35 } }),
    atk1_recover: layerPoses(raise, { effects: { bolt: 0 } }),

    // Second shot, from a low wide stance: a longer aim, then the snap shot and a stronger recoil.
    atk2_ready: layerPoses(carry, { bones: { pelvis: { y: 0.4 } } }),
    atk2_drop: layerPoses(raise, kneelStance, { effects: { bolt: 1 } }),
    atk2_aim: layerPoses(aim({ lean: -1 }), kneelStance, { effects: { bolt: 1, glint: 0.4 } }),
    atk2_steady: layerPoses(aim({ lean: -1.5 }), kneelStance, { effects: { bolt: 1, glint: 1 } }),
    atk2_shot: layerPoses(aim({ lean: 2, kick: 12, lift: 8 }), kneelStance, { effects: { bolt: 0, snap: 1 } }),
    atk2_recoil: layerPoses(aim({ lean: 2, kick: 6, lift: 12 }), kneelStance, { effects: { bolt: 0, snap: 0.3 } }),
    atk2_recover: layerPoses(raise, { bones: { pelvis: { y: 0.4 } }, effects: { bolt: 0 } }),
}

// Shots plant the feet: the soles stay flat on the ground in the wide stance.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = reload(index)

export const VANIA_POSES: PoseLibrary = poses

/**
 * Loop lengths of vania.png (LPC) and the impact moment of the thrust row both of her attacks play
 * (`VANIA_ATTACK_ROW`): five eighths into the attack. LPC sheets have no casting row, so the reload
 * keeps the standard loop.
 */
export const VANIA_CLIPS: readonly ClipDef[] = [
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
        frameRate: 9,
        frames: [
            { pose: "atk1_ready" },
            { pose: "atk1_raise" },
            { pose: "atk1_aim", hold: 2 },
            { pose: "atk1_steady" },
            { pose: "atk1_shot", impact: true },
            { pose: "atk1_recoil" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        // Same 8 ticks as the legacy row (and the first shot): stepping frame by frame in the preview
        // keeps both sides in phase, and the impact lands on the same step.
        frameRate: 9,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_drop" },
            { pose: "atk2_aim" },
            { pose: "atk2_steady", hold: 2 },
            { pose: "atk2_shot", impact: true },
            { pose: "atk2_recoil" },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const VANIA_SKIN: SkinDef = {
    name: "vania",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: [
            "f-shadow",
            "f-hair-back",
            ...legs("f"),
            "f-pelvis",
            "f-torso",
            "f-head",
            "f-hair",
            "f-upperarm-r",
            "f-forearm-r",
            "f-upperarm-l",
            "f-forearm-l",
            ...crossbow("f"),
            "f-hand-l",
            "f-hand-r",
            "f-snap",
        ],
        // Facing away: what she aims at is in front of her, so behind her on screen.
        // Facing away: the crossbow is held before her chest, but its prod and the snap rise past the
        // near shoulder, so they are drawn over the back (under the hair) to stay readable.
        back: ["b-shadow", ...legs("b"), "b-pelvis", "b-torso", "b-upperarm-r", "b-forearm-r", "b-hand-r", "b-upperarm-l", "b-forearm-l", ...crossbow("b"), "b-hand-l", "b-snap", "b-hair"],
        // Far arm and far leg behind the body, the crossbow arm in front.
        side: [
            "s-shadow",
            "s-hair-back",
            "s-upperarm-r",
            "s-forearm-r",
            "s-hand-r",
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
            ...crossbow("s"),
            "s-hand-l",
            "s-snap",
        ],
    },
    outline: { color: "#0a0608", alphaThreshold: 150 },
    palette: {
        outline: "#0a0608",
        skinLight: "#8a5638",
        skin: "#5e3522",
        skinDark: "#3a1e12",
        hairLight: "#ffffff",
        hair: "#d9dde6",
        hairDark: "#8f96a8",
        eye: "#6fd3ff",
        leatherLight: "#4e4e5a",
        leather: "#2a2a32",
        leatherDark: "#121216",
        belt: "#9a4630",
        wood: "#8a3a22",
        silver: "#d4dbe6",
    },
    clips: VANIA_CLIPS,
}
