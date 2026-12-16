/**
 * Banguela skin, rig and clips (GRI-59): the first character migrated from a legacy LPC sheet. Keeps
 * the identity of banguela.png: a stocky blue-black dragon with teal scale markings, a big low head
 * with a wide fanged muzzle and amber eyes, black bat wings folded behind the shoulders and a tail.
 *
 * The humanoid rig gets broad shoulders, a low head pushed forward and wing and tail bones
 * (`wingedRig`). Medium weight: a planted, rolling gait with the wings and tail following the stride.
 *
 * With its atlas Banguela plays the two standard attacks (a fireball hurled from the hand and a burst
 * of fire breath). Both land at the moment his legacy attack lands (`LPC_SPELLCASTER_TIMING_REFERENCE`:
 * the spellcast row of the LPC sheet), and the channel keeps the loop of its shooting row.
 */
import { proportionedHumanoidRig, wingedRig } from "../rig/humanoid.ts"
import { DEFAULT_WALK_STYLE, frontArms, layerPoses, loopPulse, plantFeet, restArms, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

const BODY = proportionedHumanoidRig("humanoid-banguela", {
    shoulder: 1.5,
    hip: 0.5,
    headDrop: 1,
    headForward: -1.5,
})

export const BANGUELA_RIG = wingedRig(BODY, {
    front: { wingL: { x: 26, y: 31 }, wingR: { x: 38, y: 31 }, tail: { x: 32, y: 44 } },
    back: { wingL: { x: 26, y: 31 }, wingR: { x: 38, y: 31 }, tail: { x: 32, y: 44 } },
    side: { wingL: { x: 35.5, y: 31 }, wingR: { x: 37, y: 30.5 }, tail: { x: 36, y: 45 } },
})

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-embers`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-fireball`, bone: "handL", view, layer: "fx", effect: "orb" },
        { id: `${p}-burst`, bone: "handL", view, layer: "fx", effect: "burst" },
        { id: `${p}-breath`, bone: "head", view, layer: "fx", effect: "breath" },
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

/** The tail shows from behind and in profile; from the front it is hidden by the body. */
const parts: PartDef[] = [
    ...commonParts("front"),
    ...commonParts("back"),
    { id: "b-tail", bone: "tail", view: "back", layer: "body" },
    ...commonParts("side"),
    { id: "s-tail", bone: "tail", view: "side", layer: "body" },
]

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]

// --- Poses -------------------------------------------------------------------------------------

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/** Wings opened by `spread` degrees: outward in front and back, lifted over the back in profile. */
function wings(spread: number, far = spread): Pose {
    return {
        views: {
            ...frontBack({ wingL: { rot: spread }, wingR: { rot: -spread } }),
            side: { wingL: { rot: -spread }, wingR: { rot: -far } },
        },
    }
}

/** Stance shared by every pose: a slight forward hunch of a heavy-headed beast. */
const posture: Pose = {
    views: {
        side: { torso: { rot: -3 }, head: { rot: -2 } },
    },
}

function banguela(...layers: Pose[]): Pose {
    return layerPoses(posture, { views: restArms }, ...layers)
}

function idle(breath: number): Pose {
    return banguela(wings(2 * breath), {
        bones: { torso: { y: breath } },
        views: { side: { tail: { rot: 3 * breath } }, back: { tail: { rot: 2 * breath } } },
    })
}

/** Planted, rolling gait: medium stride, firm bounce, short arm swing. */
export const BANGUELA_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 20,
    knee: 18,
    bob: 1.1,
    lean: -2,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 3,
    lift: 1.2,
    glow: 0,
}

/**
 * One phase of the walk: the wings flex and the tail swings with the stride. The soles stay flat: his
 * long clawed feet would otherwise dip a toe below the ground line as the legs swing.
 */
function walk(index: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    return plantFeet(layerPoses(posture, walkPose(index, WALK_FRAMES, BANGUELA_WALK_STYLE), wings(3 * swing, -3 * swing), {
        views: { side: { tail: { rot: 5 * swing } }, back: { tail: { rot: 4 * swing } } },
    }))
}

/** Channel loop poses (fire gathered over the raised hands, wings wide, embers circling). */
const CHANNEL_POSES = 5

function channel(index: number): Pose {
    const pulse = loopPulse(index, CHANNEL_POSES)
    return banguela(wings(16 + 4 * pulse, 12 + 4 * pulse), {
        bones: {
            torso: { y: -0.6 * pulse },
            fxAura: { rot: (360 / CHANNEL_POSES) * index, sx: 0.9 + 0.1 * pulse, sy: 0.9 + 0.1 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: {
            front: { ...frontArms(110 + 8 * pulse, 30), head: { y: -0.6 } },
            back: { ...frontArms(110 + 8 * pulse, 30), head: { y: -0.6 } },
            side: { ...sideArms(100 + 8 * pulse, 92 + 8 * pulse, 20, 14), torso: { rot: 4 }, head: { rot: 6 } },
        },
        effects: { aura: 0.45 + 0.55 * pulse, orb: 0.35 + 0.35 * pulse },
    })
}

const poses: Record<string, Pose> = {
    idle_0: idle(0),
    idle_1: idle(1),

    // First strike (from the resting stance, `idle_0`): fire gathers in the near hand, he rears back
    // and hurls the fireball forward.
    atk1_gather: banguela(wings(5), {
        views: {
            ...frontBack({ upperArmL: { rot: 56 }, lowerArmL: { rot: 44 }, torso: { y: -0.5 } }),
            side: { torso: { rot: 4 }, upperArmL: { rot: -34 }, lowerArmL: { rot: -36 } },
        },
        effects: { orb: 0.45 },
    }),
    atk1_rear: banguela(wings(10, 8), {
        bones: { pelvis: { y: 0.3 } },
        views: {
            ...frontBack({ upperArmL: { rot: 116 }, lowerArmL: { rot: 40 }, torso: { y: -1 }, head: { rot: 4 } }),
            side: { pelvis: { x: 1 }, torso: { rot: 9 }, head: { rot: 6 }, thighL: { rot: 4 }, thighR: { rot: -6 }, upperArmL: { rot: -58 }, lowerArmL: { rot: -28 } },
        },
        effects: { orb: 0.75 },
    }),
    atk1_swing: banguela(wings(6), {
        bones: { pelvis: { y: 0.4 } },
        views: {
            ...frontBack({ upperArmL: { rot: 150 }, lowerArmL: { rot: 16 }, torso: { y: -0.6 } }),
            side: { torso: { rot: -4 }, thighL: { rot: 10 }, thighR: { rot: -8 }, upperArmL: { rot: 30 }, lowerArmL: { rot: -6 } },
        },
        effects: { orb: 0.9 },
    }),
    atk1_snap: banguela(wings(2), {
        bones: { pelvis: { y: 0.5 } },
        views: {
            front: { upperArmL: { rot: -12 }, lowerArmL: { rot: -36 }, torso: { y: 0.8 } },
            back: { upperArmL: { rot: 156 }, lowerArmL: { rot: 10 }, torso: { y: -0.4 } },
            side: { pelvis: { x: -1 }, torso: { rot: -9 }, thighL: { rot: 15 }, thighR: { rot: -12 }, upperArmL: { rot: 74 }, lowerArmL: { rot: 6 } },
        },
        effects: { orb: 1 },
    }),
    atk1_release: banguela(wings(-2), {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { upperArmL: { rot: -26 }, lowerArmL: { rot: -46 }, torso: { y: 1.2 } },
            back: { upperArmL: { rot: 166 }, lowerArmL: { rot: 6 }, torso: { y: -0.6 } },
            side: { pelvis: { x: -1.6 }, torso: { rot: -12 }, head: { rot: -4 }, thighL: { rot: 18 }, shinL: { rot: -4 }, thighR: { rot: -14 }, upperArmL: { rot: 90 }, lowerArmL: { rot: 4 } },
        },
        effects: { orb: 1, burst: 1 },
    }),
    atk1_follow: banguela({
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { upperArmL: { rot: -14 }, lowerArmL: { rot: -30 }, torso: { y: 0.6 } },
            back: { upperArmL: { rot: 130 }, lowerArmL: { rot: 12 } },
            side: { pelvis: { x: -1 }, torso: { rot: -8 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 62 }, lowerArmL: { rot: 10 } },
        },
        effects: { burst: 0.4 },
    }),

    // Second strike (from the resting stance): he draws breath with the wings rising, then lunges and
    // breathes fire.
    atk2_inhale: banguela(wings(12, 10), {
        views: {
            ...frontBack({ torso: { y: -1 }, head: { y: -1 }, ...frontArms(18, 10) }),
            side: { pelvis: { x: 0.8 }, torso: { rot: 7 }, head: { rot: 12 }, upperArmL: { rot: -10 }, upperArmR: { rot: -14 } },
        },
    }),
    atk2_hold: banguela(wings(20, 16), {
        views: {
            front: { torso: { y: -1.4 }, head: { y: -1.4, sx: 1.04, sy: 1.04 }, ...frontArms(24, 14) },
            back: { torso: { y: -1.4 }, head: { y: -1.2 }, ...frontArms(24, 14) },
            side: { pelvis: { x: 1 }, torso: { rot: 9 }, head: { rot: 16 }, upperArmL: { rot: -14 }, upperArmR: { rot: -18 } },
        },
        effects: { breath: 0.3 },
    }),
    atk2_lunge: banguela(wings(12, 10), {
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.6 }, head: { y: 0.8 } },
            back: { torso: { y: -0.4 }, head: { y: -0.6 } },
            side: { pelvis: { x: -1 }, torso: { rot: -7 }, head: { rot: -6 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 20 } },
        },
        effects: { breath: 0.55 },
    }),
    atk2_breath: banguela(wings(8, 6), {
        bones: { pelvis: { y: 0.6 } },
        views: {
            front: { torso: { y: 1.4 }, head: { y: 2, sx: 1.06, sy: 1.06 } },
            back: { torso: { y: -0.6 }, head: { y: -1.4, sx: 0.96, sy: 0.96 } },
            side: { pelvis: { x: -2 }, torso: { rot: -14 }, head: { rot: -12 }, thighL: { rot: 19 }, shinL: { rot: -4 }, thighR: { rot: -15 }, upperArmL: { rot: 30 }, upperArmR: { rot: 22 } },
        },
        effects: { breath: 1 },
    }),
    atk2_follow: banguela(wings(4), {
        bones: { pelvis: { y: 0.4 } },
        views: {
            front: { torso: { y: 0.8 }, head: { y: 1 } },
            back: { torso: { y: -0.3 }, head: { y: -0.6 } },
            side: { pelvis: { x: -1 }, torso: { rot: -8 }, head: { rot: -6 }, thighL: { rot: 12 }, thighR: { rot: -10 }, upperArmL: { rot: 16 } },
        },
        effects: { breath: 0.4 },
    }),
}

// Attacks lunge with wide stances: the soles stay flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index)
for (let index = 0; index < CHANNEL_POSES; index++) poses[`cast_${index}`] = channel(index)

export const BANGUELA_POSES: PoseLibrary = poses

/**
 * Timing of banguela.png as the class plays it (`LPC_SPELLCASTER_TIMING_REFERENCE`): idle and walk on
 * the LPC rows; both attacks last as long as the spellcast attack and land when it lands (its last
 * frame, so the impact comes after a long anticipation); the channel keeps the shooting row loop.
 */
export const BANGUELA_CLIPS: readonly ClipDef[] = [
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
        frameRate: 18,
        frames: [
            { pose: "idle_0" },
            { pose: "atk1_gather", hold: 3 },
            { pose: "atk1_rear", hold: 4 },
            { pose: "atk1_swing", hold: 4 },
            { pose: "atk1_snap", hold: 3 },
            { pose: "atk1_release", impact: true },
            { pose: "atk1_follow", hold: 2 },
        ],
    },
    {
        action: "attacking2",
        frameRate: 18,
        frames: [
            { pose: "idle_0" },
            { pose: "atk2_inhale", hold: 4 },
            { pose: "atk2_hold", hold: 4 },
            { pose: "atk2_lunge", hold: 6 },
            { pose: "atk2_breath", impact: true },
            { pose: "atk2_follow", hold: 2 },
        ],
    },
    {
        action: "casting",
        frameRate: 14,
        // 13 ticks at 14 fps: the 13 frames of the shooting row at their rate.
        frames: Array.from({ length: CHANNEL_POSES }, (_, index) => ({ pose: `cast_${index}`, hold: index < 3 ? 3 : 2 })),
    },
]

export const BANGUELA_SKIN: SkinDef = {
    name: "banguela",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Wings behind the shoulders; fire and the circling embers in front of everything.
        front: ["f-shadow", "f-wing-l", "f-wing-r", ...legs("f"), "f-pelvis", "f-torso", "f-head", ...armL("f"), ...armR("f"), "f-fireball", "f-burst", "f-breath", "f-embers"],
        // Facing away: the fire is ahead of him, so behind him on screen; the wings cover his back.
        back: ["b-shadow", "b-breath", "b-fireball", "b-burst", ...legs("b"), "b-pelvis", "b-torso", "b-tail", ...armL("b"), ...armR("b"), "b-wing-l", "b-wing-r", "b-head", "b-embers"],
        // Far wing, arm and leg behind the body; the tail trails behind the near leg.
        side: [
            "s-shadow",
            "s-wing-r",
            ...armR("s"),
            "s-foot-r",
            "s-shin-r",
            "s-thigh-r",
            "s-tail",
            "s-wing-l",
            "s-foot-l",
            "s-shin-l",
            "s-thigh-l",
            "s-pelvis",
            "s-torso",
            "s-head",
            ...armL("s"),
            "s-fireball",
            "s-burst",
            "s-breath",
            "s-embers",
        ],
    },
    outline: { color: "#040510", alphaThreshold: 150 },
    palette: {
        outline: "#040510",
        scaleLight: "#2a4656",
        scale: "#1b2c36",
        scaleDark: "#0d1621",
        marking: "#265c78",
        wing: "#151b1d",
        wingDark: "#080a0a",
        eye: "#ffbf17",
        fang: "#8a8f96",
        fire: "#f97316",
    },
    clips: BANGUELA_CLIPS,
    // The default crop ends at the chest between the folded wings and the arms, both of which paint its
    // bottom corners (the round avatar would cut them): this crop frames horns, head and chest with the
    // wing tips and claws just inside the transparent corners.
    portrait: { crop: { x: 15, y: 12, size: 34 } },
}
