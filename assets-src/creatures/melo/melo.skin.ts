/**
 * Melo skin, rig and clips (GRI-67): an unarmed monk healer on a stocky humanoid rig. Keeps the
 * identity of melo.png: a big bald head with a short blond fringe around the back, blue eyes, a
 * charcoal-plum cassock with a shoulder mantle and two rows of gold buttons, bare shins and dark
 * sandals with cream straps. His magic is holy light (gold and white). Art lives in ./parts/*.svg.
 *
 * Equipment kit: cassock, mantle, sandals. He carries no weapon or accessory, so every clip shows
 * the same slots; the light in his hands and the prayer halo are effects (`fx` layer), not kit.
 *
 * Timing (LPC_SPELLCASTER_TIMING_REFERENCE, as Megumin): both attacks land where the class's one
 * spellcast attack lands (late in the animation), casting keeps the shoot-row loop, idle and walking
 * keep the LPC rows. Legs stay planted in every attack and in the prayer (no support-leg change).
 */
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, frontArms, idlePose, layerPoses, loopPulse, plantFeet, sideArms, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { LPC_SPELLCASTER_TIMING_REFERENCE } from "../../../scripts/creature-rig/reference.ts"

/** Broad shoulders under the mantle and slightly wider hips: a short, sturdy monk. No weapon bone. */
export const MELO_RIG = proportionedHumanoidRig("humanoid-melo", { shoulder: 1.5, hip: 0.5 })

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
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-mantle`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

/** Body slots every frame of every clip carries (the kit): checked by the tests by part name. */
export const MELO_KIT_PARTS = ["thigh-l", "thigh-r", "shin-l", "shin-r", "foot-l", "foot-r", "skirt", "torso", "mantle", "head", "hair"] as const

const legs = (p: string) => [`${p}-thigh-l`, `${p}-thigh-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-foot-l`, `${p}-foot-r`]
const arm = (p: string, side: "l" | "r") => [`${p}-upperarm-${side}`, `${p}-forearm-${side}`, `${p}-hand-${side}`, `${p}-glow-${side}`]

// --- Poses -------------------------------------------------------------------------------------

/** Same bone changes in the front and back views; `back` adds its own (forearms foreshortened). */
function frontBack(map: BonePoseMap, back: BonePoseMap = {}): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: { ...map, ...back } }
}

/** Arms hanging a little forward of the mantle, hands relaxed. */
const HOLD_ARMS: Pose["views"] = {
    ...frontBack(frontArms(5, -10)),
    side: sideArms(8, -4, 14, 8),
}

/** Seen from behind, a forearm that comes forward to the chest is mostly hidden by the body. */
const HIDDEN_FOREARMS: BonePoseMap = { lowerArmL: { sy: 0.55 }, lowerArmR: { sy: 0.55 } }

/** Hands joined before the chest (prayer); the back view hides the forearms. */
function prayerArms(upper: number, lower: number, sideUpper: number, sideLower: number): Pose["views"] {
    const arms = frontArms(upper, lower)
    return {
        front: arms,
        back: { ...arms, lowerArmL: { rot: lower, ...HIDDEN_FOREARMS.lowerArmL }, lowerArmR: { rot: -lower, ...HIDDEN_FOREARMS.lowerArmR } },
        side: sideArms(sideUpper, sideUpper - 6, sideLower, sideLower - 8),
    }
}

/** Short, measured steps of a monk; the arms barely swing under the mantle. */
export const MELO_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 20,
    knee: 22,
    bob: 0.8,
    lean: -2,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 1.5,
    lift: 1.2,
    glow: 0,
}

function walk(index: number, count: number): Pose {
    return plantFeet(walkPose(index, count, MELO_WALK_STYLE))
}

/** Healing Prayer loop: palms joined before the chest, the halo pulsing and turning behind him. */
function prayer(index: number, count: number): Pose {
    const pulse = loopPulse(index, count)
    const halo = 0.92 + 0.14 * pulse
    return layerPoses(
        {
            bones: {
                torso: { y: -0.4 * pulse },
                head: { y: 0.3 * pulse },
                fxAura: { rot: (360 / 8 / count) * index, sx: halo, sy: halo },
                shadow: { sx: 1.1, sy: 1.05 },
            },
            views: prayerArms(-30, -80, 34, 74),
            effects: { glow: 0.55 + 0.45 * pulse, aura: 0.5 + 0.5 * pulse },
        },
    )
}

const IDLE_REST = idlePose(0, 0, HOLD_ARMS)

const poses: Record<string, Pose> = {
    idle_0: IDLE_REST,
    idle_1: idlePose(0.8, 0, HOLD_ARMS),

    // First strike (blessing, the legacy spellcast): he folds his hands at the chest, opens his arms
    // and lifts them as the light gathers above his head; it flashes at the top of the raise.
    atk1_ready: layerPoses(IDLE_REST, { effects: { glow: 0.3 } }),
    atk1_fold: {
        bones: { torso: { y: 0.3 }, head: { y: 0.3 } },
        views: prayerArms(-28, -78, 30, 70),
        effects: { glow: 0.5 },
    },
    atk1_lift: {
        bones: { torso: { y: -0.5 } },
        views: {
            ...frontBack(frontArms(80, 10)),
            side: { ...sideArms(70, 60, 10, 10), torso: { rot: 2 } },
        },
        effects: { glow: 0.7, aura: 0.15 },
    },
    atk1_reach: {
        bones: { torso: { y: -1 } },
        views: {
            ...frontBack({ ...frontArms(116, 16), fxHand: { y: -30 } }, { fxHand: { y: -5 } }),
            side: { ...sideArms(104, 96, 30, 26), torso: { rot: 4 }, fxHand: { x: 3, y: -16 } },
        },
        effects: { glow: 1, aura: 0.35, orb: 0.6 },
    },
    atk1_strike: {
        bones: { torso: { y: -1.2 } },
        views: {
            ...frontBack({ ...frontArms(140, 8), fxHand: { y: -30, sx: 1.2, sy: 1.2 } }, { fxHand: { y: -6, sx: 1.2, sy: 1.2 } }),
            side: { ...sideArms(116, 106, 40, 34), torso: { rot: 5 }, fxHand: { x: 2, y: -19, sx: 1.2, sy: 1.2 } },
        },
        effects: { glow: 1, aura: 0.6, orb: 0.4, burst: 1 },
    },
    atk1_follow: {
        bones: { torso: { y: -0.4 } },
        views: {
            ...frontBack({ ...frontArms(72, -6), fxHand: { y: -30, sx: 1.4, sy: 1.4 } }, { fxHand: { y: -5, sx: 1.3, sy: 1.3 } }),
            side: { ...sideArms(78, 66, 6, 6), torso: { rot: 2 }, fxHand: { x: 2, y: -18, sx: 1.4, sy: 1.4 } },
        },
        effects: { glow: 0.6, aura: 0.3, burst: 0.4 },
    },

    // Second strike (the legacy shoot row): one palm draws back to the chest gathering light, then
    // thrusts at the target and the light flashes from it; the other hand stays at prayer.
    atk2_ready: layerPoses(IDLE_REST, { effects: { glow: 0.3 } }),
    atk2_draw: {
        bones: { torso: { y: 0.3 } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -72 }, upperArmR: { rot: 10 }, lowerArmR: { rot: 120 }, fxHand: { x: 8, y: -10 } },
                { lowerArmL: { rot: -72, sy: 0.55 }, fxHand: { x: 0, y: 0 } },
            ),
            side: { ...sideArms(-26, 22, 96, 66), torso: { rot: 5 }, fxHand: { x: 12, y: 0 } },
        },
        effects: { glow: 0.6, orb: 0.3 },
    },
    atk2_aim: {
        bones: { torso: { y: 0 } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -72 }, upperArmR: { rot: 6 }, lowerArmR: { rot: -40 }, fxHand: { x: 12, y: -6 } },
                { lowerArmL: { rot: -72, sy: 0.55 }, fxHand: { x: 0, y: 0 } },
            ),
            side: { ...sideArms(28, 22, 60, 66), torso: { rot: 2 }, fxHand: { x: 8, y: 2 } },
        },
        effects: { glow: 0.8, orb: 0.6 },
    },
    atk2_focus: {
        bones: { torso: { y: -0.3 } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -72 }, upperArmR: { rot: 18 }, lowerArmR: { rot: 30 }, fxHand: { x: 8, y: -3 } },
                { lowerArmL: { rot: -72, sy: 0.55 }, lowerArmR: { rot: 30, sy: 0.7 }, fxHand: { x: 0, y: 0 } },
            ),
            side: { ...sideArms(62, 22, 26, 66), torso: { rot: -1 }, fxHand: { x: 4, y: 0 } },
        },
        effects: { glow: 1, orb: 1 },
    },
    atk2_release: {
        bones: { torso: { y: 0.4 } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -24 }, lowerArmL: { rot: -72 }, upperArmR: { rot: 34 }, lowerArmR: { rot: 22, sy: 0.85 }, fxHand: { x: 5, y: -1, sx: 1.15, sy: 1.15 } },
                { lowerArmL: { rot: -72, sy: 0.55 }, upperArmR: { rot: -20 }, lowerArmR: { rot: 0, sy: 0.6 }, fxHand: { x: 0, y: 0 } },
            ),
            side: { ...sideArms(88, 22, 4, 66), torso: { rot: -6 }, pelvis: { x: -0.6 }, fxHand: { x: -2, y: -3, sx: 1.15, sy: 1.15 } },
        },
        effects: { glow: 1, orb: 0.3, burst: 1 },
    },
    atk2_recover: {
        bones: { torso: { y: 0.2 } },
        views: {
            ...frontBack(
                { upperArmL: { rot: -10 }, lowerArmL: { rot: -40 }, upperArmR: { rot: 20 }, lowerArmR: { rot: 10 }, fxHand: { x: 5, y: -1, sx: 1.35, sy: 1.35 } },
                { fxHand: { x: 0, y: 0, sx: 1.35, sy: 1.35 } },
            ),
            side: { ...sideArms(52, 4, 16, 20), torso: { rot: -3 }, fxHand: { x: 0, y: -2, sx: 1.35, sy: 1.35 } },
        },
        effects: { glow: 0.5, burst: 0.4 },
    },
}

/** LPC walk row: 9 frames. */
const WALK_FRAMES = 9
/** Number of unique poses in the prayer loop. */
const PRAYER_FRAMES = 7
const { cycles } = LPC_SPELLCASTER_TIMING_REFERENCE

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index, WALK_FRAMES)
for (let index = 0; index < PRAYER_FRAMES; index++) poses[`cast_${index}`] = prayer(index, PRAYER_FRAMES)

export const MELO_POSES: PoseLibrary = poses

/**
 * Clips. Attacks play at `frames × attack speed`, so only the impact fraction matters: twelve ticks
 * with the impact on the eleventh keep the late landing of the spellcast attack (as Megumin), with
 * three ticks of anticipation before the light gathers and one of follow-through.
 */
export const MELO_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_fold", hold: 3 },
            { pose: "atk1_lift", hold: 3 },
            { pose: "atk1_reach", hold: 3 },
            { pose: "atk1_strike", impact: true },
            { pose: "atk1_follow" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_draw", hold: 3 },
            { pose: "atk2_aim", hold: 3 },
            { pose: "atk2_focus", hold: 3 },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: PRAYER_FRAMES / cycles.casting,
        frames: Array.from({ length: PRAYER_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const MELO_SKIN: SkinDef = {
    name: "melo",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Arms over the head, so hands raised in the blessing pass in front of the fringe.
        front: ["f-shadow", "f-aura-back", ...legs("f"), "f-skirt", "f-torso", "f-mantle", "f-head", "f-hair", ...arm("f", "r"), ...arm("f", "l"), "f-orb", "f-burst", "f-aura-front"],
        // Facing away: what happens in front of him is behind him on screen.
        back: ["b-shadow", "b-orb", "b-burst", "b-aura-back", ...legs("b"), "b-skirt", "b-torso", "b-mantle", ...arm("b", "r"), ...arm("b", "l"), "b-head", "b-hair", "b-aura-front"],
        // Far arm and far leg behind the body, near arm in front.
        side: [
            "s-shadow",
            "s-aura-back",
            ...arm("s", "r"),
            "s-thigh-r",
            "s-shin-r",
            "s-foot-r",
            "s-thigh-l",
            "s-shin-l",
            "s-foot-l",
            "s-skirt",
            "s-torso",
            "s-mantle",
            "s-head",
            "s-hair",
            ...arm("s", "l"),
            "s-orb",
            "s-burst",
            "s-aura-front",
        ],
    },
    outline: { color: "#1c0e06", alphaThreshold: 150 },
    palette: {
        outline: "#1c0e06",
        skinLight: "#f9d5ba",
        skin: "#e4a47c",
        skinDark: "#cc8665",
        robeLight: "#4b444c",
        robe: "#3a313a",
        robeDark: "#1d131e",
        hair: "#eddf95",
        hairDark: "#a87d52",
        eyes: "#57cee4",
        lips: "#99423c",
        gold: "#dfbd00",
        straps: "#e9dcc8",
        sole: "#1c2222",
        holy: "#ffe27a",
    },
    clips: MELO_CLIPS,
    // The wide shoulder mantle reaches the bottom corners of the default crop: a wider square keeps
    // head and mantle inside the round avatar.
    portrait: { crop: { x: 15, y: 10, size: 34 } },
}
