/**
 * Robilton skin, rig and clips (GRI-75): a character migrated from the standard SVG sheet
 * (robilton.svg). Identity of the legacy sheet: an old archer with grey hair and beard, peach skin and
 * dark eyes; a purple leather coat with a dark chest plate edged in violet and a diamond rune; dark
 * legs; a dark wood bow with a lavender string and a violet arrow rest; arcane arrows with a glowing
 * tip and the small, medium and large arcane charges with their sparks. The art lives in ./parts/*.svg
 * (head, beard, hair, coat and bow copied from robilton.svg).
 *
 * The bow is carried in the same hand as in robilton.svg: on screen right facing the camera (`bowR`),
 * on screen left from behind and ahead of him in profile (`bowL`). Every pose is built by `archer`:
 * the bow hand reaches its grip point, the bow turns to its world angle whatever the arm does, and
 * the draw hand reaches the nock point of the string state the pose shows (../rig/bowHold.ts, shared
 * with Reno). Facing the camera or away from it the shot points along the view axis, so the bow is
 * held across the chest and the arrow is foreshortened (`ROBILTON_BOW.arrowScale`).
 *
 * Timing is the standard SVG one (SVG_TIMING_REFERENCE): the clips keep the loop lengths and impact
 * frames of robilton.svg, and the channel loop keeps its seven frames, so `Robilton` can play it at its
 * own rate (`robiltonCastingFrameRate`) with either visual.
 */
import { HUMANOID_RIG } from "../rig/humanoid.ts"
import { aimWeapon, reachArm, type ArmSide } from "../rig/bowHold.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, mirrorPoint, partMatrix, solveSkeleton, viewForDirection } from "../../../scripts/creature-rig/skeleton.ts"
import type { ClipDef, PartDef, Point, Pose, PoseLibrary, RigDef, RigDirection, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** The humanoid rig with a bow bone in each hand: each view draws the bow on the hand robilton.svg uses. */
function bowRig(rig: RigDef): RigDef {
    const withGrips = (view: RigView) => ({ ...rig.joints[view], bowL: rig.joints[view].handL, bowR: rig.joints[view].handR })
    return {
        ...rig,
        name: "humanoid-robilton",
        bones: [...rig.bones, { name: "bowL", parent: "handL" }, { name: "bowR", parent: "handR" }],
        joints: { front: withGrips("front"), back: withGrips("back"), side: withGrips("side") },
    }
}

export const ROBILTON_RIG = bowRig(HUMANOID_RIG)

/** Bow hand per view, as in robilton.svg; the other hand draws the string. */
export const ROBILTON_BOW_HAND: Readonly<Record<RigView, ArmSide>> = { front: "R", back: "L", side: "L" }

/** How the bow is drawn in bow space (bow.svg): keep in sync with the art. */
export const ROBILTON_BOW = {
    /** Tips, at (tipX, ±halfLength) from the grip. */
    tipX: 2,
    halfLength: 15.5,
    /** Nock point (x on the bow's axis) of each string state. */
    nock: { rest: 2, half: 6, full: 10 },
    /** Arrow length from the nock to its tip (bow-space x). */
    arrowLength: 15,
    /** Depth squeeze of the bow in each view (bow-space x; negative mirrors it so the belly faces outward). */
    viewScale: { front: -0.85, back: 0.85, side: 1 } as Readonly<Record<RigView, number>>,
    /** Squeeze of the arrow: it points toward the camera in front and away from it in back. */
    arrowScale: { front: -0.55, back: 0.55, side: 1 } as Readonly<Record<RigView, number>>,
} as const

export type BowDraw = keyof typeof ROBILTON_BOW.nock

const bowBone = (view: RigView) => `bow${ROBILTON_BOW_HAND[view]}`
const drawSide = (view: RigView): ArmSide => (ROBILTON_BOW_HAND[view] === "R" ? "L" : "R")

/** Bow-space point (grip at the origin) to the art's rest frame of a view (the grip joint, squeezed in depth). */
export function robiltonBowRestPoint(view: RigView, point: Point): Point {
    const grip = ROBILTON_RIG.joints[view][bowBone(view)]
    return { x: grip.x + point.x * ROBILTON_BOW.viewScale[view], y: grip.y + point.y }
}

/** Frame point of a bow-space point for a pose and view (the bow bone's transform). */
function bowPoint(pose: Pose, view: RigView, point: Point): Point {
    const matrix = partMatrix(ROBILTON_RIG, solveSkeleton(ROBILTON_RIG, pose, view), view, bowBone(view))
    return apply(matrix, robiltonBowRestPoint(view, point))
}

/** Bow-space x of the arrow tip when the arrow is nocked at `nockX` (the arrow is squeezed apart from the bow). */
function arrowTipX(view: RigView, nockX: number): number {
    return nockX - ROBILTON_BOW.arrowLength * (ROBILTON_BOW.arrowScale[view] / ROBILTON_BOW.viewScale[view])
}

/** Where the flying arrow of the impact frame points, in frame pixels of a direction. */
export function robiltonShotTip(action: "attacking1" | "attacking2", direction: RigDirection): Point {
    const clip = ROBILTON_CLIPS.find((entry) => entry.action === action)!
    const pose = ROBILTON_POSES[clip.frames.find((frame) => frame.impact)!.pose]
    const { view, mirrored } = viewForDirection(direction)
    const point = bowPoint(pose, view, { x: arrowTipX(view, ROBILTON_BOW.nock.rest - SHOT_TRAVEL[view]), y: 0 })
    return mirrored ? mirrorPoint(point, ROBILTON_RIG.frameSize) : point
}

/**
 * How far the released arrow has flown on the impact frame (bow-space x, as in bow.svg). From behind it
 * flies farther, so it clears his head as in robilton-attack-up-impact.
 */
const SHOT_TRAVEL: Readonly<Record<RigView, number>> = { front: 4, back: 12, side: 4 }

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

export const ROBILTON_STRING_EFFECTS = { rest: "stringRest", half: "stringHalf", full: "stringFull" } as const satisfies Record<BowDraw, string>
export const ROBILTON_ARROW_EFFECTS = { rest: "arrowRest", half: "arrowHalf", full: "arrowFull" } as const satisfies Record<BowDraw, string>
export const ROBILTON_CHARGE_EFFECTS = { small: "chargeSmall", medium: "chargeMedium", large: "chargeLarge" } as const

function bowParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    const bone = bowBone(view)
    return [
        // The bow itself is never bound to an effect: it is always drawn.
        { id: `${p}-bow`, bone, view, layer: "body" },
        ...(Object.keys(ROBILTON_BOW.nock) as BowDraw[]).flatMap((draw): PartDef[] => [
            { id: `${p}-string-${draw}`, bone, view, layer: "fx", effect: ROBILTON_STRING_EFFECTS[draw] },
            { id: `${p}-arrow-${draw}`, bone, view, layer: "fx", effect: ROBILTON_ARROW_EFFECTS[draw] },
        ]),
        { id: `${p}-shot`, bone, view, layer: "fx", effect: "shot" },
        ...Object.entries(ROBILTON_CHARGE_EFFECTS).map(([size, effect]): PartDef => ({ id: `${p}-charge-${size}`, bone, view, layer: "fx", effect })),
        { id: `${p}-spark`, bone, view, layer: "fx", effect: "spark" },
    ]
}

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
        ...bowParts(view),
    ]
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const parts: PartDef[] = VIEWS.flatMap(viewParts)

export const ROBILTON_SKIN_PARTS = parts

/** The kit robilton.svg draws in every clip and view: coat, head, hair and the bow. */
export const ROBILTON_KIT = ["torso", "skirt", "head", "hair", "bow"] as const

const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`]
const strings = (p: string) => [`${p}-string-rest`, `${p}-string-half`, `${p}-string-full`]
const arrows = (p: string) => [`${p}-arrow-rest`, `${p}-arrow-half`, `${p}-arrow-full`]
const magic = (p: string) => [`${p}-shot`, `${p}-charge-small`, `${p}-charge-medium`, `${p}-charge-large`, `${p}-spark`]

const drawOrder: SkinDef["drawOrder"] = {
    // Facing the camera: the bow hand (right on screen) holds the bow over the coat, the draw hand pulls the string.
    front: ["f-shadow", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", "f-head", "f-hair", ...armR("f"), "f-bow", ...strings("f"), ...arrows("f"), ...armL("f"), ...magic("f")],
    // Facing away: the bow is beyond him, behind on screen (as in robilton-base-up); the released arrow and the
    // charges rise over his head (robilton-attack-up-impact and robilton-cast-up-*).
    back: ["b-shadow", "b-bow", ...strings("b"), ...arrows("b"), "b-boot-l", "b-boot-r", "b-skirt", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-hair", "b-shot", "b-charge-small", "b-charge-medium", "b-charge-large", "b-spark"],
    // Profile: the far arm and boot behind the coat, the bow ahead in the near hand.
    side: ["s-shadow", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-head", "s-hair", "s-bow", ...strings("s"), ...arrows("s"), ...armL("s"), ...magic("s")],
}

// --- Bow handling ------------------------------------------------------------------------------

/** How the bow is held in one view. */
interface BowHold {
    /** Frame point of the grip (the bow hand). */
    grip: Point
    /** World angle of the bow: 0 is upright, as authored; positive is clockwise. */
    angle: number
    /** Where the draw hand goes: on the string's nock, or to a frame point. Defaults to the nock. */
    drawHand?: Point
}

interface ArcherOptions {
    /** Opacity of the nocked arrow (0 hides it). */
    arrow?: number
    effects?: Record<string, number>
}

/** One archer pose: the body layers, then the bow held per view, the string state, the arrow and the magic. */
function archer(body: Pose, holds: Readonly<Record<RigView, BowHold>>, draw: BowDraw, options: ArcherOptions = {}): Pose {
    let pose = body
    for (const view of VIEWS) {
        const hold = holds[view]
        const bowHand = ROBILTON_BOW_HAND[view]
        pose = reachArm(ROBILTON_RIG, pose, view, bowHand, hold.grip)
        pose = aimWeapon(ROBILTON_RIG, pose, view, bowBone(view), `hand${bowHand}`, hold.angle)
        pose = reachArm(ROBILTON_RIG, pose, view, drawSide(view), hold.drawHand ?? bowPoint(pose, view, { x: ROBILTON_BOW.nock[draw], y: 0 }))
    }
    const stringStates = Object.fromEntries((Object.keys(ROBILTON_BOW.nock) as BowDraw[]).map((state) => [ROBILTON_STRING_EFFECTS[state], state === draw ? 1 : 0]))
    const arrowStates = Object.fromEntries((Object.keys(ROBILTON_BOW.nock) as BowDraw[]).map((state) => [ROBILTON_ARROW_EFFECTS[state], state === draw ? (options.arrow ?? 0) : 0]))
    return layerPoses(pose, { effects: { shot: 0, spark: 0, chargeSmall: 0, chargeMedium: 0, chargeLarge: 0, ...stringStates, ...arrowStates, ...options.effects } })
}

/** The bow carried upright at his side (robilton-base-*): grip at the hand of robilton.svg, the free hand by the hip. */
function carry(lift = 0, swing = 0): Readonly<Record<RigView, BowHold>> {
    return {
        front: { grip: { x: 46.5, y: 35 + lift }, angle: swing, drawHand: { x: 19.8, y: 41.5 + lift } },
        back: { grip: { x: 17.5, y: 35 + lift }, angle: -swing, drawHand: { x: 44.2, y: 41.5 + lift } },
        side: { grip: { x: 21.5, y: 35 + lift }, angle: swing, drawHand: { x: 35, y: 41.5 + lift } },
    }
}

/** Aimed shot: across the chest toward the camera, over the shoulders away from it, upright in profile. */
const AIM: Readonly<Record<RigView, BowHold>> = {
    front: { grip: { x: 32, y: 34 }, angle: 90 },
    back: { grip: { x: 32, y: 26 }, angle: 90 },
    side: { grip: { x: 26.5, y: 33 }, angle: 0 },
}

/** Quick shot: the bow canted, as in instinctive shooting. */
const CANT: Readonly<Record<RigView, BowHold>> = {
    front: { grip: { x: 33, y: 35 }, angle: 64 },
    back: { grip: { x: 31, y: 27 }, angle: 116 },
    side: { grip: { x: 27, y: 34 }, angle: -28 },
}

/** The channel: the bow tilted (robilton-cast-*), drawn by turns while the charge grows at the arrow tip. */
const CHANNEL: Readonly<Record<RigView, BowHold>> = {
    front: { grip: { x: 32.5, y: 38 }, angle: 84 },
    back: { grip: { x: 32, y: 26 }, angle: 96 },
    side: { grip: { x: 26, y: 32.5 }, angle: -6 },
}

type HoldChange = Partial<Record<RigView, { dx?: number; dy?: number; turn?: number }>>

function shift(holds: Readonly<Record<RigView, BowHold>>, change: HoldChange): Record<RigView, BowHold> {
    return Object.fromEntries(
        VIEWS.map((view) => {
            const hold = holds[view]
            const delta = change[view] ?? {}
            return [view, { ...hold, grip: { x: hold.grip.x + (delta.dx ?? 0), y: hold.grip.y + (delta.dy ?? 0) }, angle: hold.angle + (delta.turn ?? 0) }]
        })
    ) as Record<RigView, BowHold>
}

/** Weight forward on the release: lean in profile, a small dip facing the camera. */
const lunge = (amount: number): Pose => ({
    views: {
        side: { pelvis: { x: -1 * amount }, torso: { rot: -6 * amount }, head: { rot: -2 * amount }, thighL: { rot: 10 * amount }, thighR: { rot: -9 * amount } },
        front: { torso: { y: 0.8 * amount } },
        back: { torso: { y: -0.6 * amount } },
    },
})
/** Weight back while drawing. */
const settle = (amount: number): Pose => ({
    views: {
        side: { pelvis: { x: 0.8 * amount }, torso: { rot: 4 * amount }, head: { rot: 2 * amount } },
        front: { torso: { y: -0.6 * amount } },
        back: { torso: { y: -0.6 * amount } },
    },
})

/** An old archer's measured step: short stride, little bounce, the bow barely swinging. */
export const ROBILTON_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 22,
    knee: 22,
    bob: 0.8,
    lean: -2,
    armSwing: 12,
    frontArmSwing: 4,
    pelvisSway: 1.5,
    lift: 1.2,
    glow: 0,
}

/** Distinct poses of the channel loop, played a, b, c, d, d, c, b as the casting row of robilton.svg. */
export const ROBILTON_CAST_SEQUENCE: readonly number[] = [0, 1, 2, 3, 3, 2, 1]

const CAST_EFFECTS: readonly { draw: BowDraw; arrow: number; effects: Record<string, number>; rise: number }[] = [
    { draw: "rest", arrow: 0, effects: {}, rise: 0 },
    { draw: "half", arrow: 0, effects: { chargeSmall: 1 }, rise: 0 },
    { draw: "full", arrow: 1, effects: { chargeMedium: 1 }, rise: -1 },
    { draw: "full", arrow: 1, effects: { chargeLarge: 1 }, rise: 0 },
]

function cast(index: number): Pose {
    const step = CAST_EFFECTS[index]
    // The wider casting shadow of robilton.svg (robilton-cast-shadow).
    const body: Pose = { bones: { shadow: { sx: 1.23, sy: 1.2 }, torso: { y: step.rise } } }
    return archer(body, shift(CHANNEL, { front: { dy: step.rise }, back: { dy: step.rise }, side: { dy: step.rise } }), step.draw, { arrow: step.arrow, effects: step.effects })
}

const poses: Record<string, Pose> = {
    // Breath and a spark on the bow (robilton-idle-*-b: the figure 1 px higher and a spark by the bow).
    idle_0: archer(idlePose(0, 0), carry(0), "rest"),
    idle_1: archer(idlePose(-1, 0), carry(-1), "rest", { effects: { spark: 1 } }),

    // Aimed shot: raise the bow with the arrow appearing (robilton-attack-*-a), nock, half draw, full draw,
    // release (the arrow flies on with the medium charge at its tip), follow through, lower the bow.
    atk1_ready: archer(settle(0.2), shift(AIM, { front: { dy: 2 }, back: { dy: 2 }, side: { dx: -1, turn: -8 } }), "rest", { arrow: 0.45 }),
    atk1_nock: archer(settle(0.5), AIM, "rest", { arrow: 1 }),
    atk1_half: archer(settle(0.8), AIM, "half", { arrow: 1 }),
    atk1_full: archer(settle(1), AIM, "full", { arrow: 1, effects: { chargeSmall: 0.5 } }),
    atk1_release: archer(lunge(1), AIM, "rest", { effects: { shot: 1 } }),
    atk1_follow: archer(lunge(0.7), shift(AIM, { front: { dy: 1 }, back: { dy: -1 }, side: { turn: 6 } }), "rest", { effects: { shot: 0.4 } }),
    atk1_recover: archer(settle(0.2), shift(AIM, { front: { dy: 3, turn: -20 }, back: { dy: 2, turn: 20 }, side: { dx: -1, dy: 1.5, turn: -14 } }), "rest"),

    // Quick shot: cant the bow and snap the string back, then release.
    atk2_ready: archer(settle(0.4), CANT, "rest", { arrow: 0.6 }),
    atk2_snap: archer(settle(0.8), CANT, "half", { arrow: 1 }),
    atk2_full: archer(settle(1), CANT, "full", { arrow: 1, effects: { chargeSmall: 0.6 } }),
    atk2_release: archer(lunge(1.1), shift(CANT, { side: { turn: -4 }, front: { turn: -4 }, back: { turn: 4 } }), "rest", { effects: { shot: 1 } }),
    atk2_recover: archer(lunge(0.5), shift(CANT, { front: { dy: 2, turn: 8 }, back: { dy: 1, turn: -8 }, side: { dy: 1, turn: 10 } }), "rest", { effects: { shot: 0.35 } }),
}

// Lunges and draws keep the soles flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    const swing = Math.sin((2 * Math.PI * index) / WALK_FRAMES)
    poses[`walk_${index}`] = plantFeet(archer(walkPose(index, WALK_FRAMES, ROBILTON_WALK_STYLE), carry(0, 3 * swing), "rest"))
}
for (let index = 0; index < CAST_EFFECTS.length; index++) poses[`cast_${index}`] = cast(index)

export const ROBILTON_POSES: PoseLibrary = poses

/** The timing of robilton.svg (SVG_TIMING_REFERENCE): loop lengths and the impact frame of each attack. */
export const ROBILTON_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_nock" },
            { pose: "atk1_half" },
            { pose: "atk1_full" },
            { pose: "atk1_release", hold: 2, impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [{ pose: "atk2_ready" }, { pose: "atk2_snap" }, { pose: "atk2_full" }, { pose: "atk2_release", hold: 2, impact: true }, { pose: "atk2_recover" }],
    },
    {
        action: "casting",
        frameRate: 8,
        // Seven frames per loop, as the casting row of robilton.svg (CAST_FRAMES): Robilton sets the rate of
        // this loop from its frame count so it lasts the whole channel.
        frames: ROBILTON_CAST_SEQUENCE.map((pose) => ({ pose: `cast_${pose}` })),
    },
]

if (ROBILTON_CAST_SEQUENCE.length !== CAST_FRAMES) throw new Error("Robilton's channel loop must keep the seven frames of robilton.svg")

export const ROBILTON_PALETTE = {
    outline: "#13091d",
    leather: "#6d2a83",
    leatherDark: "#3f1856",
    plate: "#2a1238",
    trim: "#8b5cf6",
    rune: "#c084fc",
    skin: "#d9a989",
    hair: "#b7b7b7",
    beard: "#c7c7c7",
    legs: "#1a1321",
    wood: "#3a2118",
    string: "#e9d5ff",
    arcane: "#c084fc",
} as const

export const ROBILTON_SKIN: SkinDef = {
    name: "robilton",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/bow.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder,
    outline: { color: ROBILTON_PALETTE.outline, alphaThreshold: 150 },
    palette: { ...ROBILTON_PALETTE },
    clips: ROBILTON_CLIPS,
}
