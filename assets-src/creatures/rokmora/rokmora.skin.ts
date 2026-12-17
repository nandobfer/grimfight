/**
 * Rokmora skin, rig and clips (GRI-70): the stone goliath hermit, a character that replaces a
 * standard SVG sheet (`rokmora.svg`), like the Dranho and Iago pilots. Keeps its identity (grey stone
 * body with dark cracks, big round head, long rust beard, brown-grey trousers, gnarled wooden staff
 * with a forked head and a violet crystal, violet star ring when it reads the sky) on a broad, heavy
 * build.
 *
 * The staff is a `weapon` bone in the `R` hand: screen-right in the front and back views, as in the
 * legacy sheet. In profile that is the far hand, so the staff arm is drawn over the body, as the
 * legacy profile draws both arms over the torso, and the resting staff leans back over the shoulder,
 * clear of the face.
 *
 * Movement contrast with Iago: a slow, planted walk with the staff as a walking stick, and two staff
 * strikes with a long anticipation and the weight shifting behind them. Timing follows the SVG sheet
 * it replaces (`SVG_TIMING_REFERENCE`). Every clip keeps the whole kit (staff, beard and trousers).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and hips and long, heavy arms; the staff is held in the `R` hand. */
export const ROKMORA_RIG = armedRig(proportionedHumanoidRig("humanoid-rokmora", { shoulder: 2, hip: 1, arm: 1.5 }), "handR")

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Equipment every frame keeps (GRI-70 kit): the staff, the beard and the trousers. */
export const ROKMORA_KIT_PARTS = ["staff", "beard", "pelvis", "thigh-l", "thigh-r"] as const

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-stars`, bone: "fxAura", view, layer: "fx", effect: "stars" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-beard`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-staff`, bone: "weapon", view, layer: "body" },
        { id: `${p}-glow`, bone: "weapon", view, layer: "fx", effect: "glow" },
        { id: `${p}-flash`, bone: "weapon", view, layer: "fx", effect: "flash" },
        { id: `${p}-dust`, bone: "root", view, layer: "fx", effect: "dust" },
    ]
}

const parts: PartDef[] = [...viewParts("front"), ...viewParts("back"), ...viewParts("side")]

export const ROKMORA_SKIN_PARTS = parts

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const staffArm = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-staff`, `${p}-glow`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Resting stance: heavy arms hanging out from the broad body, the staff upright in the `R` hand (leaning back over the shoulder in profile). */
const stance: Pose = {
    views: {
        ...frontBack({ upperArmL: { rot: 6 }, lowerArmL: { rot: -8 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 4 }, weapon: { rot: 8 } }),
        side: { upperArmL: { rot: 6 }, lowerArmL: { rot: 8 }, upperArmR: { rot: -12 }, lowerArmR: { rot: 6 }, weapon: { rot: 24 } },
    },
}

/** Slow, planted walk: short stride, heavy bounce, little arm swing and a slight forward stoop. */
export const ROKMORA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 18,
    knee: 20,
    bob: 1.4,
    lean: -4,
    armSwing: 6,
    frontArmSwing: 3,
    pelvisSway: 2.5,
    lift: 1.2,
    glow: 0.3,
}

function walk(index: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    // The staff swings forward with each step, like a walking stick.
    const cane: Pose = {
        views: {
            ...frontBack({ weapon: { rot: 3 * swing } }),
            side: { weapon: { rot: -6 * swing } },
        },
    }
    return layerPoses(walkPose(index, WALK_FRAMES, ROKMORA_WALK_STYLE), stance, cane)
}

/** Reading the sky: the free arm raised to the stars, the staff lifted upright, the star ring turning around Rokmora. */
function stargaze(index: number): Pose {
    const pulse = loopPulse(index, CAST_FRAMES)
    const ring = 0.86 + 0.2 * pulse
    return layerPoses({
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { y: -10, rot: (360 / CAST_FRAMES) * index * 0.2, sx: ring, sy: ring },
            shadow: { sx: 1.06, sy: 1.06 },
        },
        views: {
            front: { head: { y: -0.4 }, upperArmL: { rot: 128 + 6 * pulse }, lowerArmL: { rot: 22 }, upperArmR: { rot: -40 }, lowerArmR: { rot: -24 }, weapon: { rot: 64 } },
            back: { upperArmL: { rot: 128 + 6 * pulse }, lowerArmL: { rot: 22 }, upperArmR: { rot: -40 }, lowerArmR: { rot: -24 }, weapon: { rot: 64 } },
            side: { torso: { rot: 4 }, head: { rot: 6 }, upperArmL: { rot: 150 + 6 * pulse }, lowerArmL: { rot: 14 }, upperArmR: { rot: 56 }, lowerArmR: { rot: -40 }, weapon: { rot: -46 } },
        },
        effects: { stars: 0.45 + 0.55 * pulse, glow: 0.6 + 0.4 * pulse },
    })
}

const REST_POSE = layerPoses(idlePose(0, 0, stance.views), { effects: { glow: 0.3 } })

const poses: Record<string, Pose> = {
    idle_0: REST_POSE,
    idle_1: layerPoses(idlePose(-0.8, 0, stance.views), { effects: { glow: 0.5 } }),

    // First strike: an overhead staff slam. The staff is hauled up behind the head (weight back),
    // then brought down in front with the whole body, raising stone dust where the head lands.
    atk1_ready: layerPoses(stance, { effects: { glow: 0.3 } }),
    atk1_windup: {
        bones: { pelvis: { y: 0.5 } },
        views: {
            ...frontBack({ torso: { y: -0.6, rot: 2 }, upperArmR: { rot: -110 }, lowerArmR: { rot: -20 }, weapon: { rot: 80 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -10 } }),
            side: { pelvis: { x: 1.4 }, torso: { rot: 7 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmR: { rot: -170 }, lowerArmR: { rot: 0 }, weapon: { rot: 223, sy: 0.8 }, upperArmL: { rot: -20 }, lowerArmL: { rot: 10 } },
        },
        effects: { glow: 0.6 },
    },
    atk1_raise: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            ...frontBack({ torso: { y: -1, rot: 3 }, upperArmR: { rot: -150 }, lowerArmR: { rot: -20 }, weapon: { rot: 100 }, upperArmL: { rot: 18 }, lowerArmL: { rot: -12 } }),
            side: { pelvis: { x: 1.8 }, torso: { rot: 10 }, thighL: { rot: 10 }, shinL: { rot: -4 }, thighR: { rot: -10 }, upperArmR: { rot: -185 }, lowerArmR: { rot: 0 }, weapon: { rot: 265, sy: 0.7 }, upperArmL: { rot: -26 }, lowerArmL: { rot: 12 } },
        },
        effects: { glow: 1 },
    },
    atk1_slam: {
        bones: { pelvis: { y: 0.8 } },
        views: {
            front: { torso: { y: 1, rot: -2 }, upperArmR: { rot: 24, sy: 0.7 }, lowerArmR: { rot: -24 }, weapon: { rot: 160, sy: 0.45 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            // Seen from behind, the strike goes away from the camera: the arm reaches forward (shortened) and
            // the staff comes down until its head hits the ground just ahead, beside the hip.
            back: { torso: { y: -1, rot: -2 }, upperArmR: { rot: -24 }, lowerArmR: { rot: -16 }, weapon: { rot: 200, sy: 0.35 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            side: {
                pelvis: { x: -1.8 },
                torso: { rot: -12 },
                thighL: { rot: 20 },
                shinL: { rot: -6 },
                thighR: { rot: -18 },
                shinR: { rot: -10 },
                upperArmR: { rot: 22 },
                lowerArmR: { rot: 0 },
                weapon: { rot: -128, sy: 0.8 },
                upperArmL: { rot: 30 },
                lowerArmL: { rot: 10 },
            },
        },
        effects: { glow: 1, dust: 1 },
    },
    atk1_follow: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 0.6, rot: -1 }, upperArmR: { rot: 20, sy: 0.75 }, lowerArmR: { rot: -20 }, weapon: { rot: 150, sy: 0.5 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            back: { torso: { y: -0.6, rot: -1 }, upperArmR: { rot: -20 }, lowerArmR: { rot: -14 }, weapon: { rot: 196, sy: 0.4 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            side: { pelvis: { x: -1.4 }, torso: { rot: -9 }, thighL: { rot: 16 }, thighR: { rot: -14 }, shinR: { rot: -8 }, upperArmR: { rot: 18 }, lowerArmR: { rot: 0 }, weapon: { rot: -120, sy: 0.8 }, upperArmL: { rot: 24 }, lowerArmL: { rot: 10 } },
        },
        effects: { glow: 0.6, dust: 0.45 },
    },
    atk1_recover: layerPoses(stance, {
        bones: { pelvis: { y: 0.2 } },
        views: {
            ...frontBack({ upperArmR: { rot: 10 }, lowerArmR: { rot: -10 } }),
            side: { pelvis: { x: -0.5 }, torso: { rot: -3 }, thighL: { rot: 6 }, thighR: { rot: -6 }, upperArmR: { rot: 20 }, weapon: { rot: -20 } },
        },
        effects: { glow: 0.4 },
    }),

    // Second strike: a heavy jab. The staff is drawn back along the hip, then driven head-first
    // at the target with a step forward, the crystal flashing on contact.
    atk2_ready: layerPoses(stance, { effects: { glow: 0.3 } }),
    atk2_draw: {
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { rot: 2 }, upperArmR: { rot: -8 }, lowerArmR: { rot: -40 }, weapon: { rot: -34, sy: 0.9 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -10 } },
            back: { torso: { rot: 2 }, upperArmR: { rot: -30 }, lowerArmR: { rot: -40 }, weapon: { rot: 70 }, upperArmL: { rot: 12 }, lowerArmL: { rot: -10 } },
            side: { pelvis: { x: 1.2 }, torso: { rot: 6 }, thighL: { rot: 6 }, thighR: { rot: -8 }, upperArmR: { rot: -30 }, lowerArmR: { rot: 70 }, weapon: { rot: -130 }, upperArmL: { rot: 10 }, lowerArmL: { rot: 10 } },
        },
        effects: { glow: 0.6 },
    },
    atk2_coil: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { rot: 3, y: -0.4 }, upperArmR: { rot: -10 }, lowerArmR: { rot: -46 }, weapon: { rot: -23, sy: 0.9 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -12 } },
            back: { torso: { rot: 3, y: -0.4 }, upperArmR: { rot: -36 }, lowerArmR: { rot: -48 }, weapon: { rot: 80 }, upperArmL: { rot: 14 }, lowerArmL: { rot: -12 } },
            side: { pelvis: { x: 1.8 }, torso: { rot: 9 }, thighL: { rot: 14 }, shinL: { rot: -6 }, thighR: { rot: -10 }, shinR: { rot: -6 }, upperArmR: { rot: -40 }, lowerArmR: { rot: 80 }, weapon: { rot: -130 }, upperArmL: { rot: 4 }, lowerArmL: { rot: 12 } },
        },
        effects: { glow: 1 },
    },
    atk2_thrust: {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1 }, upperArmR: { rot: 25 }, lowerArmR: { rot: -60 }, weapon: { rot: -55 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            back: { torso: { y: -1 }, upperArmR: { rot: -160 }, lowerArmR: { rot: 6 }, weapon: { rot: 160, sy: 0.42 }, upperArmL: { rot: 8 }, lowerArmL: { rot: -6 } },
            side: {
                pelvis: { x: -1.4 },
                torso: { rot: -10 },
                thighL: { rot: 22 },
                shinL: { rot: -4 },
                thighR: { rot: -18 },
                shinR: { rot: -12 },
                upperArmR: { rot: 18 },
                lowerArmR: { rot: 30 },
                weapon: { rot: -138, sy: 0.75 },
                upperArmL: { rot: 30 },
                lowerArmL: { rot: 20 },
            },
        },
        effects: { glow: 1, flash: 1 },
    },
    atk2_recover: layerPoses(stance, {
        views: {
            ...frontBack({ upperArmR: { rot: 8 }, lowerArmR: { rot: -10 } }),
            side: { pelvis: { x: -0.6 }, torso: { rot: -4 }, thighL: { rot: 8 }, thighR: { rot: -8 }, upperArmR: { rot: 24 }, weapon: { rot: -24 } },
        },
        effects: { glow: 0.4, flash: 0.3 },
    }),
}

const GROUNDED_VIEWS: readonly RigView[] = ["front", "back", "side"]
const LEGS = [
    { thigh: "thighL", foot: "footL" },
    { thigh: "thighR", foot: "footR" },
] as const

function ankleY(pose: Pose, view: RigView, foot: string): number {
    return apply(solveSkeleton(ROKMORA_RIG, pose, view).get(foot)!, { x: 0, y: 0 }).y
}

/**
 * Keeps the soles on the ground line in every view: a lowered pelvis or a bent stance would push the
 * ankles below their resting height, so each leg that sinks is lifted back from the thigh (twice,
 * since a rotated pelvis turns the thigh offset slightly). Only sinking legs change.
 */
export function groundRokmoraLegs(pose: Pose): Pose {
    let grounded = pose
    for (let pass = 0; pass < 2; pass++) {
        const views: Partial<Record<RigView, BonePoseMap>> = {}
        for (const view of GROUNDED_VIEWS) {
            const map: Record<string, { y: number }> = {}
            for (const { thigh, foot } of LEGS) {
                const drop = ankleY(grounded, view, foot) - ankleY(REST_POSE, view, foot)
                if (drop > 0) map[thigh] = { y: -drop }
            }
            views[view] = map
        }
        grounded = layerPoses(grounded, { views })
    }
    return grounded
}

// Strikes shift the weight with wide stances: the soles stay flat and on the ground line.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = groundRokmoraLegs(plantFeet(poses[name]))
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = stargaze(index)

export const ROKMORA_POSES: PoseLibrary = poses

/** Same timing rules as the SVG creatures: loop lengths and impact fractions of rokmora.svg. */
export const ROKMORA_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_raise" },
            { pose: "atk1_slam", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_draw" },
            { pose: "atk2_coil" },
            { pose: "atk2_thrust", hold: 2, impact: true },
            { pose: "atk2_recover" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const ROKMORA_SKIN: SkinDef = {
    name: "rokmora",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-stars", ...legs("f"), "f-pelvis", "f-torso", ...armL("f"), "f-head", "f-beard", ...staffArm("f"), "f-flash", "f-dust"],
        // Facing away: the staff and what happens in front of Rokmora are behind him on screen.
        back: ["b-shadow", "b-dust", "b-staff", "b-glow", "b-flash", ...legs("b"), "b-pelvis", "b-torso", "b-beard", ...armL("b"), "b-upperarm-r", "b-forearm-r", "b-hand-r", "b-head", "b-stars"],
        // Far leg behind; the staff arm over the body (as the legacy profile), the near arm in front of everything.
        side: [
            "s-shadow",
            "s-stars",
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            ...staffArm("s"),
            "s-head",
            "s-beard",
            ...armL("s"),
            "s-flash",
            "s-dust",
        ],
    },
    outline: { color: "#1d2220", alphaThreshold: 150 },
    palette: {
        outline: "#1d2220",
        stoneLight: "#c5cac5",
        stone: "#8f9490",
        stoneDark: "#5f6663",
        crack: "#59615d",
        beard: "#b4531f",
        beardDark: "#6f2d12",
        cloth: "#5c5042",
        clothDark: "#4f463a",
        foot: "#31251c",
        wood: "#6f4527",
        woodLight: "#9a6a3a",
        crystal: "#a78bfa",
        star: "#f5f3ff",
        dust: "#d6d3d1",
    },
    clips: ROKMORA_CLIPS,
    // GRI-70: the broad shoulders, the fists and the staff paint the bottom corners of the default
    // crop, so the portrait frames the head, the beard and the staff head a little wider.
    portrait: { crop: { x: 14, y: 10, size: 36 } },
}
