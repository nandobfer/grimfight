/**
 * Nala skin, rig and clips (GRI-80): the naga archer of nala.svg on the humanoid rig. She keeps her
 * identity (green scaled face with yellow serpent eyes, black hair with a ponytail, dark green leather
 * top with a band, scaled arms, the serpent coil she glides on, the wooden bow, the venom burst of her
 * shots and the venom orb of her cast) with the rig's contour and 3/4 perspective. Art lives in
 * ./parts/*.svg.
 *
 * She has no legs, like Ragnaros (GRI-71): her lower body is a serpent coil bound to the pelvis. The
 * three tails of the legacy sheet (neutral, step a, step b) are parts switched by pose effects
 * (`tailA`, `tailB`, `tailC`), exactly one per pose. The leg bones stay in the skeleton (feet pivot,
 * origin and Arcade body are the shared ones) but carry no part. The coil rests on the feet line; the
 * legacy coil went about two pixels below it, the rig keeps it above.
 *
 * The bow is the `weapon` bone in the `R` hand, as in the legacy front rows (bow on screen right). Every
 * pose is built by `archer`, after Reno (GRI-61): the bow hand reaches its grip point (two-bone reach),
 * the bow turns to its world angle, and the draw hand reaches the nock of the string state the pose
 * shows. The two attacks are two distinct shots: a standing charged shot and a quick canted shot.
 *
 * Clips keep the legacy frame counts tick by tick (svg layout):
 *
 * | Clip       | Legacy frames | Atlas ticks | Impact (1-based) |
 * | ---------- | ------------- | ----------- | ---------------- |
 * | idle       | 2             | 2           | -                |
 * | walking    | 9             | 9           | -                |
 * | attacking1 | 8             | 8           | 5                |
 * | attacking2 | 6             | 6           | 4                |
 * | casting    | 7             | 7           | -                |
 *
 * The class plays her casting clip at its own rate (`Nala.playCastingAnimation`), so the casting clip
 * must keep the 7 played frames of the legacy row: its duration on screen is frames / rate.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { layerPoses } from "../rig/poses.ts"
import { apply, partMatrix, resolveBonePoses, solveSkeleton, type Matrix } from "../../../scripts/creature-rig/skeleton.ts"
import type { ClipDef, PartDef, Point, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * An adult, lithe huntress (owner rule "Face and maturity", GRI-74): narrow shoulders, a raised head on
 * a long neck and long arms (an archer's reach); the bow is held in the `R` hand.
 */
export const NALA_PROPORTIONS = { shoulder: -1.5, headDrop: -1.5, arm: 1.5 } as const
export const NALA_RIG = armedRig(proportionedHumanoidRig("humanoid-nala", NALA_PROPORTIONS), "handR")

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Coils of the serpent body, one visible per pose. */
export const NALA_TAIL_EFFECTS = ["tailA", "tailB", "tailC"] as const
export type NalaTail = (typeof NALA_TAIL_EFFECTS)[number]

/** Parts present in every frame of every clip (her kit), by part name without the view prefix. */
export const NALA_KIT = ["bow", "head", "ponytail", "torso", "hips", "hand-l", "hand-r"] as const

/** Bones of the legs: Nala has none, so no part is bound to them. */
export const NALA_LEG_BONES = ["thighL", "shinL", "footL", "thighR", "shinR", "footR"] as const

/** How the bow is drawn in bow space (defs.svg): keep in sync with the art. */
export const NALA_BOW = {
    /** Nock point (x on the bow's axis) of each string state. */
    nock: { rest: 0.8, half: 4.5, full: 8 },
    /** Where the venom burst of a release sits, ahead of the belly. */
    burst: -9,
} as const

export type BowDraw = keyof typeof NALA_BOW.nock
const DRAWS = Object.keys(NALA_BOW.nock) as BowDraw[]

export const NALA_STRING_EFFECTS = { rest: "stringRest", half: "stringHalf", full: "stringFull" } as const satisfies Record<BowDraw, string>
export const NALA_ARROW_EFFECTS = { rest: "arrowRest", half: "arrowHalf", full: "arrowFull" } as const satisfies Record<BowDraw, string>

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-orb`, bone: "fxAura", view, layer: "fx", effect: "orb" },
        { id: `${p}-tail-a`, bone: "pelvis", view, layer: "body", effect: "tailA" },
        { id: `${p}-tail-b`, bone: "pelvis", view, layer: "body", effect: "tailB" },
        { id: `${p}-tail-c`, bone: "pelvis", view, layer: "body", effect: "tailC" },
        { id: `${p}-hips`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-ponytail`, bone: "head", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-bow`, bone: "weapon", view, layer: "body" },
        ...DRAWS.flatMap((draw): PartDef[] => [
            { id: `${p}-string-${draw}`, bone: "weapon", view, layer: "fx", effect: NALA_STRING_EFFECTS[draw] },
            { id: `${p}-arrow-${draw}`, bone: "weapon", view, layer: "fx", effect: NALA_ARROW_EFFECTS[draw] },
        ]),
        { id: `${p}-burst`, bone: "weapon", view, layer: "fx", effect: "burst" },
    ]
}

const parts: PartDef[] = VIEWS.flatMap(viewParts)

export const NALA_SKIN_PARTS = parts

const tails = (p: string) => [`${p}-tail-a`, `${p}-tail-b`, `${p}-tail-c`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`]
const bow = (p: string) => [`${p}-bow`, `${p}-string-rest`, `${p}-string-half`, `${p}-string-full`]
const arrows = (p: string) => [`${p}-arrow-rest`, `${p}-arrow-half`, `${p}-arrow-full`]

const drawOrder: SkinDef["drawOrder"] = {
    // Facing the camera: the coil under her, the ponytail behind her shoulder, the bow in front.
    front: ["f-shadow", "f-ponytail", ...tails("f"), "f-hips", "f-torso", "f-head", ...armR("f"), ...bow("f"), "f-hand-r", ...armL("f"), ...arrows("f"), "f-burst", "f-orb"],
    // Facing away: the bow and the shots are beyond her, so behind her on screen; the tail tip rises behind the coil.
    back: ["b-shadow", "b-burst", ...bow("b"), ...arrows("b"), "b-hand-r", ...armR("b"), ...tails("b"), "b-hips", "b-torso", ...armL("b"), "b-head", "b-ponytail", "b-orb"],
    // The far arm holds the bow out in front: the arm goes behind, bow and hand over the body.
    side: ["s-shadow", "s-ponytail", ...armR("s"), ...tails("s"), "s-hips", "s-torso", "s-head", ...bow("s"), "s-hand-r", ...armL("s"), ...arrows("s"), "s-burst", "s-orb"],
}

// --- Bow handling (after reno.skin.ts) ------------------------------------------------------------

const degrees = (radians: number) => (radians * 180) / Math.PI
const matrixAngle = (matrix: Matrix) => degrees(Math.atan2(matrix[1], matrix[0]))
const origin = (matrix: Matrix | undefined): Point => apply(matrix!, { x: 0, y: 0 })
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
const length = (point: Point) => Math.hypot(point.x, point.y)

const ARMS = { L: ["upperArmL", "lowerArmL", "handL"], R: ["upperArmR", "lowerArmR", "handR"] } as const

/** Absolute rotation of one bone in one view: adds what the pose is missing to reach `rot`. */
function setRotation(pose: Pose, view: RigView, bone: string, rot: number): Pose {
    const current = resolveBonePoses(pose, view)[bone]?.rot ?? 0
    return layerPoses(pose, { views: { [view]: { [bone]: { rot: rot - current } } } })
}

/** Two-bone reach: the hand joint lands on `target` (or as close as the arm allows), elbow bent downward. */
function reach(pose: Pose, view: RigView, side: keyof typeof ARMS, target: Point): Pose {
    const [upper, lower, hand] = ARMS[side]
    const joints = NALA_RIG.joints[view]
    const world = solveSkeleton(NALA_RIG, pose, view)
    const parentAngle = matrixAngle(world.get("torso")!)
    const shoulder = origin(world.get(upper))
    const upperRest = sub(joints[lower], joints[upper])
    const lowerRest = sub(joints[hand], joints[lower])
    const l1 = length(upperRest)
    const l2 = length(lowerRest)
    const toTarget = sub(target, shoulder)
    const distance = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, length(toTarget)))
    const towards = Math.atan2(toTarget.y, toTarget.x)
    const bend = Math.acos((l1 * l1 + distance * distance - l2 * l2) / (2 * l1 * distance))
    const elbows = [towards + bend, towards - bend].map((angle) => ({ angle, elbow: { x: shoulder.x + l1 * Math.cos(angle), y: shoulder.y + l1 * Math.sin(angle) } }))
    const { angle: upperAngle, elbow } = elbows[0].elbow.y >= elbows[1].elbow.y ? elbows[0] : elbows[1]
    const handPoint = { x: shoulder.x + distance * Math.cos(towards), y: shoulder.y + distance * Math.sin(towards) }
    const lowerAngle = Math.atan2(handPoint.y - elbow.y, handPoint.x - elbow.x)
    const restUpper = Math.atan2(upperRest.y, upperRest.x)
    const restLower = Math.atan2(lowerRest.y, lowerRest.x)
    const upperRot = degrees(upperAngle - restUpper) - parentAngle
    const lowerRot = degrees(lowerAngle - restLower) - degrees(upperAngle - restUpper)
    return setRotation(setRotation(pose, view, upper, upperRot), view, lower, lowerRot)
}

/** Turns the bow to a world angle: 0 is upright with the belly toward -x (where the arrow flies); positive is clockwise. */
function aimBow(pose: Pose, view: RigView, angle: number): Pose {
    const handAngle = matrixAngle(solveSkeleton(NALA_RIG, setRotation(pose, view, "weapon", 0), view).get("handR")!)
    return setRotation(pose, view, "weapon", angle - handAngle)
}

/** Where the nock of a string state is, in frame pixels, for the bow of a pose. */
function nockPoint(pose: Pose, view: RigView, draw: BowDraw): Point {
    const matrix = partMatrix(NALA_RIG, solveSkeleton(NALA_RIG, pose, view), view, "weapon")
    const grip = NALA_RIG.joints[view].weapon
    return apply(matrix, { x: grip.x + NALA_BOW.nock[draw], y: grip.y })
}

/** How the bow is held in one view. */
interface BowHold {
    /** Frame point of the grip (the bow hand). */
    grip: Point
    /** World angle of the bow (see `aimBow`). */
    angle: number
    /** Where the draw hand goes: on the string's nock, or to a frame point. Defaults to the nock. */
    drawHand?: Point
}

type Holds = Readonly<Record<RigView, BowHold>>

interface ArcherOptions {
    tail: NalaTail
    arrow?: boolean
    /** Pixels the hold points move up with the body (the legacy rows lift a frame by 1 px). */
    lift?: number
    effects?: Readonly<Record<string, number>>
}

/** Effects of a pose with the given coil visible (and the others hidden). */
function coil(tail: NalaTail): Record<string, number> {
    return { tailA: 0, tailB: 0, tailC: 0, [tail]: 1 }
}

/** One archer pose: the body layers, then the bow held per view, the string state, the arrow and the coil. */
function archer(body: Pose, holds: Holds, draw: BowDraw, options: ArcherOptions): Pose {
    const lift = options.lift ?? 0
    const up = (point: Point): Point => ({ x: point.x, y: point.y - lift })
    let pose = body
    for (const view of VIEWS) {
        const hold = holds[view]
        pose = reach(pose, view, "R", up(hold.grip))
        pose = aimBow(pose, view, hold.angle)
        pose = reach(pose, view, "L", hold.drawHand ? up(hold.drawHand) : nockPoint(pose, view, draw))
    }
    const strings = Object.fromEntries(DRAWS.map((state) => [NALA_STRING_EFFECTS[state], state === draw ? 1 : 0]))
    const arrowsShown = Object.fromEntries(DRAWS.map((state) => [NALA_ARROW_EFFECTS[state], options.arrow && state === draw ? 1 : 0]))
    return layerPoses(pose, { effects: { burst: 0, orb: 0, ...strings, ...arrowsShown, ...coil(options.tail), ...options.effects } })
}

// --- Poses -------------------------------------------------------------------------------------

/** Bow lowered at her side as in the legacy idle rows; the free hand rests by the coil. `swing` sways the bow. */
function carry(swing = 0): Holds {
    return {
        front: { grip: { x: 43.5, y: 42 }, angle: 14 + swing, drawHand: { x: 21, y: 42.5 } },
        back: { grip: { x: 43.5, y: 41.5 }, angle: -14 - swing, drawHand: { x: 21, y: 42.5 } },
        // Legacy side rows: the bow held low and level in front of her.
        side: { grip: { x: 24, y: 37 }, angle: -88 + swing, drawHand: { x: 30, y: 43 } },
    }
}

/** Charged shot: the bow raised and aimed straight at the target. */
const AIM: Holds = {
    // Facing the camera: the bow held level at the chest, the string drawn to the jaw.
    front: { grip: { x: 35, y: 35 }, angle: -90 },
    back: { grip: { x: 36, y: 24 }, angle: 90 },
    side: { grip: { x: 22.5, y: 33 }, angle: 0 },
}

/** Quick shot: the bow canted, as in instinctive shooting. */
const CANT: Holds = {
    front: { grip: { x: 37, y: 36.5 }, angle: -62 },
    back: { grip: { x: 37, y: 25 }, angle: 118 },
    side: { grip: { x: 23, y: 35.5 }, angle: -22 },
}

/** Cast: the bow lowered at her side, the free hand raised toward the venom orb. */
const CAST: Holds = {
    front: { grip: { x: 43.5, y: 42 }, angle: 14, drawHand: { x: 27.5, y: 37.5 } },
    back: { grip: { x: 43.5, y: 41.5 }, angle: -14, drawHand: { x: 27.5, y: 31.5 } },
    side: { grip: { x: 35.5, y: 42.5 }, angle: -10, drawHand: { x: 24, y: 36 } },
}

/** Leans back into the draw (`amount` 0..1). */
const settle = (amount: number): Pose => ({
    views: {
        side: { torso: { rot: 4 * amount }, head: { rot: 2 * amount } },
        front: { torso: { y: -0.5 * amount } },
        back: { torso: { y: -0.5 * amount } },
    },
})

/** Leans into the release (`amount` 0..1). */
const lunge = (amount: number): Pose => ({
    views: {
        side: { torso: { rot: -6 * amount }, head: { rot: -2 * amount } },
        front: { torso: { y: 0.6 * amount } },
        back: { torso: { y: -0.5 * amount } },
    },
})

/** The glide: the torso sways over the coil (`side` 1 or -1). */
const sway = (side: 1 | -1): Pose => ({
    views: {
        front: { torso: { rot: -3 * side }, head: { rot: 2 * side } },
        back: { torso: { rot: 3 * side }, head: { rot: -2 * side } },
        side: { torso: { rot: -2 }, head: { rot: 1 * side } },
    },
})

/** The whole figure one pixel up (the legacy rows lift a frame by 1 px); the shadow stays. */
const LIFT: Pose = { bones: { pelvis: { y: -1 } } }

/**
 * Breath of the rest and channel loops: the body rises a pixel and the coil stays on the ground, so
 * the idle and casting frames keep one ground row (no origin jump).
 */
const BREATH: Pose = { bones: { torso: { y: -1 } } }

/** Venom orb of the cast at `pulse` (0..1). */
function orb(pulse: number, lift = 0): Pose {
    const scale = 0.55 + 0.45 * pulse
    const body = layerPoses({ bones: { fxAura: { sx: scale, sy: scale } } }, lift ? BREATH : {})
    return archer(body, CAST, "rest", { tail: "tailA", lift, effects: { orb: 0.55 + 0.45 * pulse } })
}

const poses: Record<string, Pose> = {
    idle_0: archer({}, carry(), "rest", { tail: "tailA" }),
    idle_1: archer(BREATH, carry(), "rest", { tail: "tailA", lift: 1 }),

    walk_a: archer(sway(1), carry(-4), "rest", { tail: "tailB" }),
    walk_b: archer(sway(-1), carry(4), "rest", { tail: "tailC" }),
    walk_a_up: archer(layerPoses(sway(1), LIFT), carry(-4), "rest", { tail: "tailB", lift: 1 }),
    walk_b_up: archer(layerPoses(sway(-1), LIFT), carry(4), "rest", { tail: "tailC", lift: 1 }),

    // Charged shot: nock, half draw, full draw (the coil gathers), release with the venom burst, follow-through.
    atk1_nock: archer(settle(0.4), AIM, "rest", { tail: "tailB", arrow: true }),
    atk1_half: archer(settle(0.8), AIM, "half", { tail: "tailB", arrow: true }),
    atk1_full: archer(layerPoses(settle(1), LIFT), AIM, "full", { tail: "tailB", arrow: true, lift: 1 }),
    atk1_release: archer(lunge(1), AIM, "rest", { tail: "tailC", effects: { burst: 1 } }),
    atk1_follow: archer(lunge(0.6), AIM, "rest", { tail: "tailA", effects: { burst: 0.45 } }),

    // Quick shot: cant the bow, a short fast draw, release, follow-through.
    atk2_cant: archer(settle(0.5), CANT, "rest", { tail: "tailC", arrow: true }),
    atk2_snap: archer(settle(0.9), CANT, "half", { tail: "tailC", arrow: true }),
    atk2_full: archer(settle(1), CANT, "full", { tail: "tailB", arrow: true }),
    atk2_release: archer(lunge(1), CANT, "rest", { tail: "tailC", effects: { burst: 1 } }),
    atk2_follow: archer(lunge(0.6), CANT, "rest", { tail: "tailA", effects: { burst: 0.45 } }),

    cast_a: orb(0.3),
    cast_b: orb(1),
    cast_b_up: orb(1, 1),
}

export const NALA_POSES: PoseLibrary = poses

/** Walking ticks of nala.svg: step, rest, other step, rest, then the steps lifted by a pixel. */
const WALK_TICKS = ["walk_a", "idle_0", "walk_b", "idle_1", "walk_a_up", "idle_0", "walk_b_up", "idle_1", "walk_a"] as const

/** Casting ticks of nala.svg: rest, the orb swells, holds a tick a pixel higher, fades and settles. */
const CAST_TICKS = ["idle_0", "cast_a", "cast_b", "cast_b_up", "cast_a", "idle_1", "idle_0"] as const

/**
 * Frame counts and impacts of nala.svg, tick by tick (one tick = one legacy frame). Anticipation: three
 * ticks before each impact (nock, half and full draw; cant, snap and full draw), then a follow-through.
 */
export const NALA_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 3,
        frames: [{ pose: "idle_0" }, { pose: "idle_1" }],
    },
    {
        action: "walking",
        frameRate: 10,
        frames: WALK_TICKS.map((pose) => ({ pose })),
    },
    {
        action: "attacking1",
        frameRate: 12,
        frames: [
            { pose: "idle_0" },
            { pose: "atk1_nock" },
            { pose: "atk1_half" },
            { pose: "atk1_full" },
            { pose: "atk1_release", impact: true },
            { pose: "atk1_follow" },
            { pose: "idle_1" },
            { pose: "idle_0" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_cant" },
            { pose: "atk2_snap" },
            { pose: "atk2_full" },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_follow" },
            { pose: "idle_0" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: CAST_TICKS.map((pose) => ({ pose })),
    },
]

/** Sampled from nala.svg. */
export const NALA_PALETTE = {
    outline: "#0b1a0e",
    scalesLight: "#6f8f3a",
    scales: "#3f6b2b",
    scalesDark: "#1d3d1d",
    belly: "#b6c76c",
    leather: "#1e4a31",
    leatherDark: "#071713",
    hair: "#050505",
    eyes: "#f4d34d",
    wood: "#8a5a2b",
    venom: "#72d63c",
} as const

export const NALA_SKIN: SkinDef = {
    name: "nala",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder,
    outline: { color: NALA_PALETTE.outline, alphaThreshold: 150 },
    palette: { ...NALA_PALETTE },
    clips: NALA_CLIPS,
}
