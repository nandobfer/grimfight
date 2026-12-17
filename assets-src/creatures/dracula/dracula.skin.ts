/**
 * Dracula skin, rig and clips (GRI-62): the first character migrated from a legacy LPC sheet. Keeps
 * the identity of dracula.png: silver spiky hair, pale skin, blue eyes and fangs, a long black coat
 * open on a red vest, a high pointed collar, a red cape on the back and large black bat wings.
 *
 * Movement: an agile, upright melee fighter. Long light strides with a forward lean, wings that
 * breathe in the idle and beat with the walk, open wide on every wind-up and sweep back on the
 * strike. Timing follows the LPC sheet it replaces (`LPC_TIMING_REFERENCE`, the zombie's): the
 * first attack (claw thrust, the one the class plays) lands halfway, the second (overhead claw
 * rake) at two thirds. LPC sheets have no casting row, so the blood channel keeps the standard loop.
 */
import { proportionedHumanoidRig, wingedRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, frontArms, idlePose, restArms, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const DRACULA_RIG = wingedRig(proportionedHumanoidRig("humanoid-dracula", { shoulder: 0.5 }))

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-stab`, bone: "fxHand", view, layer: "fx", effect: "stab" },
        { id: `${p}-rake`, bone: "fxHand", view, layer: "fx", effect: "rake" },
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

/** Upright, proud posture shared by every pose: chin a little up, shoulders back. */
const posture: Pose = {
    views: {
        side: { torso: { rot: 1 }, head: { rot: 2 } },
    },
}

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/**
 * Wing spread: positive opens the wings upward (wind-ups, channel), negative sweeps them down and
 * back (strikes). `fold` narrows them toward the shoulder blades.
 */
function wings(open: number, fold = 1): Pose {
    return {
        views: {
            ...frontBack({ wingL: { rot: open, sx: fold }, wingR: { rot: -open, sx: fold } }),
            side: { wingL: { rot: -open, sx: fold }, wingR: { rot: -0.8 * open, sx: fold } },
        },
    }
}

/** Claws ready: the near hand half raised in front of him, the other low. */
const guardArms: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 14 }, lowerArmL: { rot: 4 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 6 } }),
        side: { upperArmL: { rot: 32 }, lowerArmL: { rot: 22 }, upperArmR: { rot: 12 }, lowerArmR: { rot: 10 } },
    },
}

function dracula(...layers: Pose[]): Pose {
    return layerPoses(posture, ...layers)
}

function idle(breath: number): Pose {
    return dracula(idlePose(0.6 * breath, 0), wings(4 * breath))
}

/** Agile stride: long, light steps with a forward lean and little bounce. */
export const DRACULA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 28,
    knee: 28,
    bob: 0.8,
    lean: -6,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 2,
    lift: 1.6,
    glow: 0,
}

/** One phase of the walk: the wings beat twice per cycle, once per step. */
function walk(index: number): Pose {
    const beat = Math.cos((Math.PI * 4 * index) / WALK_FRAMES)
    return dracula(walkPose(index, WALK_FRAMES, DRACULA_WALK_STYLE), wings(2 + 3 * beat))
}

/** Blood channel: hands forward, wings half open, the blood aura swelling and turning around him. */
function channel(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    return dracula(wings(6 + 3 * pulse), {
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / CAST_FRAMES) * index, sx: 0.85 + 0.15 * pulse, sy: 0.85 + 0.15 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            ...frontBack({ upperArmL: { rot: 34 + 6 * pulse }, lowerArmL: { rot: 64 }, upperArmR: { rot: -34 - 6 * pulse }, lowerArmR: { rot: -64 } }),
            side: { head: { rot: 4 }, upperArmL: { rot: 92 + 6 * pulse }, lowerArmL: { rot: 22 }, upperArmR: { rot: 80 + 6 * pulse }, lowerArmR: { rot: 18 } },
        },
        effects: { aura: 0.45 + 0.55 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike (claw thrust): the near claw draws back with the wings opening, then he lunges
    // and drives it straight into the target.
    atk1_ready: dracula(guardArms, wings(2)),
    atk1_rear: dracula(wings(9), {
        bones: { pelvis: { y: 0.3 } },
        views: {
            ...frontBack({ torso: { y: -1 }, upperArmL: { rot: 46 }, lowerArmL: { rot: 56 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 9 }, head: { rot: 4 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 24 }, lowerArmR: { rot: 14 } },
        },
    }),
    atk1_lunge: dracula(wings(4), {
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.4 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -18 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: -1 }, torso: { rot: -8 }, thighL: { rot: 14 }, thighR: { rot: -12 }, upperArmL: { rot: 58 }, lowerArmL: { rot: 12 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk1_stab: dracula(wings(-6), {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1.2 }, head: { y: 0.6 }, upperArmL: { rot: -26 }, lowerArmL: { rot: -38 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
            back: { torso: { y: -0.6 }, upperArmL: { rot: 158 }, lowerArmL: { rot: 6 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
            side: {
                pelvis: { x: -2.2 },
                torso: { rot: -14 },
                head: { rot: -6 },
                thighL: { rot: 22 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -8 },
                upperArmL: { rot: 88 },
                lowerArmL: { rot: 4 },
                upperArmR: { rot: -12 },
                lowerArmR: { rot: 10 },
            },
        },
        effects: { stab: 1 },
    }),
    atk1_follow: dracula(wings(-4), {
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { torso: { y: 1 }, upperArmL: { rot: -18 }, lowerArmL: { rot: -30 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
            back: { torso: { y: -0.4 }, upperArmL: { rot: 138 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 10 } },
            side: { pelvis: { x: -1.8 }, torso: { rot: -11 }, head: { rot: -4 }, thighL: { rot: 20 }, thighR: { rot: -16 }, upperArmL: { rot: 76 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 10 } },
        },
        effects: { stab: 0.45 },
    }),
    atk1_recover: dracula(guardArms, wings(1), {
        views: {
            ...frontBack({ torso: { y: 0.4 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
    }),

    // Second strike (overhead claw rake): the near claw rises behind his head, then tears down
    // across the target in three red rakes.
    atk2_ready: dracula(guardArms, wings(2)),
    atk2_raise: dracula(wings(9), {
        bones: { pelvis: { y: 0.3 } },
        views: {
            ...frontBack({ torso: { y: -1 }, head: { rot: 4 }, upperArmL: { rot: 150 }, lowerArmL: { rot: 24 }, upperArmR: { rot: -10 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: 1.2 }, torso: { rot: 7 }, head: { rot: 4 }, thighL: { rot: 4 }, thighR: { rot: -6 }, upperArmL: { rot: 206 }, lowerArmL: { rot: 34 }, upperArmR: { rot: 18 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk2_swing: dracula(wings(3), {
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: 0.2 }, upperArmL: { rot: 70 }, lowerArmL: { rot: 6 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -6 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 104 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 8 }, lowerArmR: { rot: 10 } },
        },
    }),
    atk2_rake: dracula(wings(-6), {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1.2, rot: 3 }, head: { rot: -3 }, upperArmL: { rot: -30 }, lowerArmL: { rot: -34 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } },
            back: { torso: { y: -0.4, rot: -3 }, upperArmL: { rot: 140 }, lowerArmL: { rot: -10 }, upperArmR: { rot: -8 }, lowerArmR: { rot: 8 } },
            side: {
                pelvis: { x: -2 },
                torso: { rot: -14 },
                head: { rot: -6 },
                thighL: { rot: 20 },
                shinL: { rot: -6 },
                thighR: { rot: -16 },
                shinR: { rot: -8 },
                upperArmL: { rot: 34 },
                lowerArmL: { rot: -12 },
                upperArmR: { rot: -10 },
                lowerArmR: { rot: 10 },
            },
        },
        effects: { rake: 1 },
    }),
    atk2_recover: dracula(guardArms, wings(0), {
        views: {
            ...frontBack({ torso: { y: 0.5 } }),
            side: { pelvis: { x: -0.8 }, torso: { rot: -5 }, thighL: { rot: 8 }, thighR: { rot: -8 } },
        },
        effects: { rake: 0.35 },
    }),

    // Portrait: the first idle pose with the wings folded behind the shoulders, so they frame him
    // without reaching the corners the round avatar cuts.
    portrait: dracula(idlePose(0, 0, { ...restArms, front: frontArms(-2, 0) }), wings(14, 0.55)),
}

// Attacks lunge with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = channel(index)

export const DRACULA_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of dracula.png (LPC, the zombie's layout): the claw thrust lands
 * halfway and the claw rake at two thirds. The blood channel keeps the standard casting loop.
 */
export const DRACULA_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_rear", hold: 2 },
            { pose: "atk1_lunge" },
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
            { pose: "atk2_swing" },
            { pose: "atk2_rake", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const DRACULA_SKIN: SkinDef = {
    name: "dracula",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-aura", "f-wing-l", "f-wing-r", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-stab", "f-rake"],
        // Facing away: the strikes land at the raised claw beside his head, drawn last so the hair and
        // the wings never hide the contact. The wings rise from under the cape.
        back: ["b-shadow", "b-aura", ...legs("b"), "b-wing-l", "b-wing-r", "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-stab", "b-rake"],
        side: [
            "s-shadow",
            "s-aura",
            "s-wing-r",
            ...armR("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-wing-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            ...armL("s"),
            "s-stab",
            "s-rake",
        ],
    },
    outline: { color: "#080a0a", alphaThreshold: 150 },
    palette: {
        outline: "#080a0a",
        skinLight: "#fde6d3",
        skin: "#f9d5ba",
        skinDark: "#cc8665",
        hairLight: "#f2f7f8",
        hair: "#b8bbbc",
        hairDark: "#6e777c",
        coatLight: "#3a4248",
        coat: "#22282a",
        coatDark: "#101414",
        vestLight: "#ae424a",
        vest: "#832121",
        vestDark: "#551c22",
        wingLight: "#5a606a",
        wing: "#3a3a48",
        wingDark: "#22222c",
        eye: "#57cee4",
        blood: "#dc2626",
    },
    clips: DRACULA_CLIPS,
    portrait: { pose: "portrait" },
}
