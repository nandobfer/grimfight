/**
 * Zairon skin, rig and clips (GRI-53): the first character replacing a legacy LPC sheet. Keeps the
 * identity of zairon.png: tan skin, a heavy black mane and long beard, blue eyes, the red clip in
 * the hair, a purple one-shoulder tunic over bare arms, purple trousers and dark boots, and the
 * ritual dagger that only shows when he strikes (the LPC thrust and slash rows).
 *
 * A necromancer with a brawler's build: shoulders a little wider than Dranho's, a firm walk with
 * less glide, and attacks that drive the dagger with dark magic. Timing follows the LPC sheet it
 * replaces (`LPC_TIMING_REFERENCE`); the summoning loop keeps the standard casting cycle.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, castPose, DEFAULT_WALK_STYLE, frontArms, HUMANOID_POSES, idlePose, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const ZAIRON_RIG = armedRig(proportionedHumanoidRig("humanoid-zairon", { shoulder: 1 }))

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "fxHand", view, layer: "fx", effect: "burst" },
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
        // The dagger is drawn only while he strikes, like the weapon layer of the LPC sheet.
        { id: `${p}-dagger`, bone: "weapon", view, layer: "body", effect: "dagger" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
    ]
}

const parts: PartDef[] = [
    ...commonParts("front"),
    { id: "f-hair-back", bone: "head", view: "front", layer: "body" },
    ...commonParts("back"),
    ...commonParts("side"),
    { id: "s-hair-back", bone: "head", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-dagger`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]

// --- Poses -------------------------------------------------------------------------------------

/** Fists at the sides, held a little away from the broad body. */
const fists: Pose["views"] = {
    front: { upperArmL: { rot: 7 }, lowerArmL: { rot: -8 }, upperArmR: { rot: -7 }, lowerArmR: { rot: 8 } },
    back: { upperArmL: { rot: 7 }, lowerArmL: { rot: -8 }, upperArmR: { rot: -7 }, lowerArmR: { rot: 8 } },
    side: { upperArmL: { rot: 6 }, lowerArmL: { rot: 10 }, upperArmR: { rot: -4 }, lowerArmR: { rot: 8 } },
}

/** Firm, grounded walk: shorter stride than Dranho's glide, more bounce, no hand glow. */
export const ZAIRON_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 24,
    bob: 1.2,
    lean: -2,
    armSwing: 16,
    frontArmSwing: 5,
    pelvisSway: 2.5,
    lift: 1.5,
    glow: 0,
}

/** A caster strike from the humanoid library, with the dagger drawn and the dark magic on it. */
function strike(name: string): Pose {
    return plantFeet(layerPoses(HUMANOID_POSES[name], { effects: { dagger: 1 } }))
}

/**
 * The thrust seen from the front or the back: the dagger arm cocks up beside the head and stabs down
 * across the body toward the target, the other fist kept low (the generic caster spreads both arms).
 */
function thrust(name: string, front: BonePoseMap, back: BonePoseMap = front): Pose {
    const generic = HUMANOID_POSES[name]
    return plantFeet({
        bones: generic.bones,
        views: { side: generic.views?.side, front, back },
        effects: { ...generic.effects, dagger: 1 },
    })
}

const lowFist: BonePoseMap = { upperArmR: { rot: -10 }, lowerArmR: { rot: 12 } }
const twoHandedRelease: Pose = {
    views: {
        front: { ...frontArms(-30, -30), torso: { y: 0.8 }, fxHand: { y: 1 } },
        back: { ...frontArms(148, 12), torso: { y: -0.5 } },
        side: { ...sideArms(72, 62, 14, 12), torso: { rot: -12 }, thighL: { rot: 14 }, thighR: { rot: -12 } },
    },
    effects: { dagger: 1, glow: 1, burst: 1 },
}

const poses: Record<string, Pose> = {
    idle_0: idlePose(0, 0, fists),
    idle_1: idlePose(1, 0, fists),

    // First strike (LPC thrust): the dagger gathers a dark bolt, then is driven forward.
    atk1_ready: strike("atk1_ready"),
    atk1_windup: thrust("atk1_windup", { ...lowFist, upperArmL: { rot: 40 }, lowerArmL: { rot: 66 }, torso: { y: -1 } }),
    atk1_charge: thrust(
        "atk1_charge",
        { ...lowFist, upperArmL: { rot: 52 }, lowerArmL: { rot: 92 }, torso: { y: -1.5 }, fxHand: { x: -9, y: -16 } },
        { ...lowFist, upperArmL: { rot: 52 }, lowerArmL: { rot: 92 }, torso: { y: -1.5 }, fxHand: { x: -9, y: 6 } }
    ),
    atk1_strike: thrust(
        "atk1_strike",
        { ...lowFist, upperArmL: { rot: -16 }, lowerArmL: { rot: -36 }, torso: { y: 1 }, fxHand: { x: 1, y: 1 } },
        { ...lowFist, upperArmL: { rot: -16 }, lowerArmL: { rot: -36 }, torso: { y: 1 }, fxHand: { x: 1, y: -1 } }
    ),
    atk1_follow: thrust(
        "atk1_follow",
        { ...lowFist, upperArmL: { rot: -10 }, lowerArmL: { rot: -26 }, torso: { y: 0.5 }, fxHand: { x: 1, y: 3, sx: 1.3, sy: 1.3 } },
        { ...lowFist, upperArmL: { rot: -10 }, lowerArmL: { rot: -26 }, torso: { y: 0.5 }, fxHand: { x: 1, y: -3, sx: 1.3, sy: 1.3 } }
    ),
    atk1_recover: thrust("atk1_recover", { upperArmL: { rot: 6 }, lowerArmL: { rot: -12 }, upperArmR: { rot: -7 }, lowerArmR: { rot: 8 } }),

    // Second strike (LPC slash): the dagger rises overhead and rips a dark arc downward.
    atk2_ready: strike("atk2_ready"),
    atk2_gather: strike("atk2_gather"),
    atk2_prep: strike("atk2_prep"),
    atk2_release: plantFeet(twoHandedRelease),
    atk2_recover: strike("atk2_recover"),
}

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walkPose(index, WALK_FRAMES, ZAIRON_WALK_STYLE)
// Arise: arms raised over the summoning ring, the skulls turning around him.
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = castPose(index, CAST_FRAMES)

export const ZAIRON_POSES: PoseLibrary = poses

/**
 * Loop lengths and impact fractions of zairon.png (LPC): the thrust lands halfway, the slash at two
 * thirds, both after at least two ticks of wind-up. LPC sheets have no casting row, so the summon
 * keeps the standard loop.
 */
export const ZAIRON_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk2_prep", hold: 2 },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const ZAIRON_SKIN: SkinDef = {
    name: "zairon",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-aura-back", "f-hair-back", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), ...armR("f"), "f-head", "f-orb", "f-burst", "f-aura-front"],
        // Facing away: the bolt and the arc happen in front of him, so behind him on screen.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-aura-front"],
        // Far arm and far leg behind the body, the mane behind the head, near arm over the beard.
        side: [
            "s-shadow",
            "s-aura-back",
            ...armR("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-hair-back",
            "s-head",
            ...armL("s"),
            "s-orb",
            "s-burst",
            "s-aura-front",
        ],
    },
    outline: { color: "#1a0f24", alphaThreshold: 150 },
    palette: {
        outline: "#1a0f24",
        skinLight: "#eab78a",
        skin: "#c98a5a",
        skinDark: "#94592f",
        hairLight: "#5a5f6a",
        hair: "#30333b",
        hairDark: "#141519",
        eye: "#3fa9e0",
        tunicLight: "#b06ae0",
        tunic: "#7f30b8",
        tunicDark: "#4a1a70",
        boots: "#3a1458",
        ornament: "#b8342a",
        blade: "#a7afbe",
        necro: "#a855f7",
    },
    clips: ZAIRON_CLIPS,
    // The broad bare arms reach the bottom corners of the default crop (the round avatar cuts them),
    // so the portrait frames the whole width of the shoulders and fists.
    portrait: { crop: { x: 14, y: 8, size: 36 } },
}
