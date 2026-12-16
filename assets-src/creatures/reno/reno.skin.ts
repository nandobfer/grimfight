/**
 * Reno skin, rig and clips (GRI-61): the first playable character migrated from an LPC sheet
 * (reno.png). Identity of its walk and thrust rows: spiky silver hair, tan skin, cyan eyes, an
 * ice-white tank top over a slate band, a dark belt, ice gloves and white-blue trousers and boots.
 * Owner decision D2 (revised in plan v2): he carries a huge ice longbow, almost his own height, in
 * every action and direction and in the portrait. The idle rows of reno.png already showed him with a
 * bow facing down; the atlas gives him the same kit in every clip.
 *
 * Movement: an athletic archer. A springy walk with the bow upright in the near hand, and two shots
 * that leave on the impact frame: a charged shot (nock, half draw, full draw, release) and a quick
 * canted shot that throws a volley of frost shards. Reno played a single attack on his legacy sheet;
 * with the atlas he alternates both (owner decision D1), and both release at the moment that attack
 * landed (`RENO_LEGACY_ATTACK_ROWS`, through `lpcTimingReference`). The ice shard leaves from the
 * release point of the shot (`renoReleasePoint`, copied for the game in `RenoBowShot.ts`).
 *
 * The bow sits on the `weapon` bone of the near hand (`armedRig(..., "handL")`). Every pose is built
 * by `archer`: the bow hand reaches its grip point (two-bone reach), the bow turns to its world angle
 * whatever the arm does, and the draw hand reaches the nock point of the string state the pose shows.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { apply, mirrorPoint, partMatrix, resolveBonePoses, solveSkeleton, viewForDirection, type Matrix } from "../../../scripts/creature-rig/skeleton.ts"
import type { ClipDef, PartDef, Point, Pose, PoseLibrary, RigDirection, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Broad shoulders and slightly wider hips; the big hair comes from the parts. The bow is in the near hand. */
export const RENO_RIG = armedRig(proportionedHumanoidRig("humanoid-reno", { shoulder: 1.5, hip: 0.5, arm: 0.5 }), "handL")

/** How the bow is drawn in bow space (bow.svg): keep in sync with the art. */
export const RENO_BOW = {
    /** Crystal tips, at (tipX, ±halfLength) from the grip. */
    tipX: 2.4,
    halfLength: 23.6,
    /** Nock point (x on the bow's axis) of each string state. */
    nock: { rest: 2.2, half: 8, full: 13 },
    /** Depth squeeze of the bow in each view (bow-space x). */
    viewScale: { front: 0.8, back: 0.8, side: 1 } as Readonly<Record<RigView, number>>,
} as const

export type BowDraw = keyof typeof RENO_BOW.nock

/** Bow-space point (grip at the origin) to the art's rest frame of a view (the `weapon` joint, squeezed in depth). */
export function renoBowRestPoint(view: RigView, point: Point): Point {
    const grip = RENO_RIG.joints[view].weapon
    return { x: grip.x + point.x * RENO_BOW.viewScale[view], y: grip.y + point.y }
}

/** Bow-space point where the shot leaves the bow: the center of the release flash, before the belly. */
export const RENO_BOW_RELEASE: Point = { x: -7, y: 0 }

/** Where the shot leaves the bow on the impact frame of an attack, in frame pixels of a direction. */
export function renoReleasePoint(action: "attacking1" | "attacking2", direction: RigDirection): Point {
    const clip = RENO_CLIPS.find((entry) => entry.action === action)!
    const pose = RENO_POSES[clip.frames.find((frame) => frame.impact)!.pose]
    const { view, mirrored } = viewForDirection(direction)
    const matrix = partMatrix(RENO_RIG, solveSkeleton(RENO_RIG, pose, view), view, "weapon")
    const point = apply(matrix, renoBowRestPoint(view, RENO_BOW_RELEASE))
    return mirrored ? mirrorPoint(point, RENO_RIG.frameSize) : point
}

/** Both crystal tips of the bow in frame pixels of a view, for a pose. */
export function renoBowTips(pose: Pose, view: RigView): [Point, Point] {
    const matrix = partMatrix(RENO_RIG, solveSkeleton(RENO_RIG, pose, view), view, "weapon")
    return [
        apply(matrix, renoBowRestPoint(view, { x: RENO_BOW.tipX, y: -RENO_BOW.halfLength })),
        apply(matrix, renoBowRestPoint(view, { x: RENO_BOW.tipX, y: RENO_BOW.halfLength })),
    ]
}

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Bow parts, all on the `weapon` bone. The bow itself is never bound to an effect: it is always drawn. */
export const RENO_BOW_PART = "bow"
export const RENO_STRING_EFFECTS = { rest: "stringRest", half: "stringHalf", full: "stringFull" } as const satisfies Record<BowDraw, string>
export const RENO_ARROW_EFFECTS = { rest: "arrowRest", half: "arrowHalf", full: "arrowFull" } as const satisfies Record<BowDraw, string>

function bowParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-bow-glow`, bone: "weapon", view, layer: "fx", effect: "bowGlow" },
        { id: `${p}-${RENO_BOW_PART}`, bone: "weapon", view, layer: "body" },
        ...(Object.keys(RENO_BOW.nock) as BowDraw[]).flatMap((draw): PartDef[] => [
            { id: `${p}-string-${draw}`, bone: "weapon", view, layer: "fx", effect: RENO_STRING_EFFECTS[draw] },
            { id: `${p}-arrow-${draw}`, bone: "weapon", view, layer: "fx", effect: RENO_ARROW_EFFECTS[draw] },
        ]),
        { id: `${p}-release`, bone: "weapon", view, layer: "fx", effect: "release" },
        { id: `${p}-volley`, bone: "weapon", view, layer: "fx", effect: "volley" },
    ]
}

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-frost`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-foot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-foot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-shin-l`, bone: "shinL", view, layer: "body" },
        { id: `${p}-shin-r`, bone: "shinR", view, layer: "body" },
        { id: `${p}-thigh-l`, bone: "thighL", view, layer: "body" },
        { id: `${p}-thigh-r`, bone: "thighR", view, layer: "body" },
        { id: `${p}-pelvis`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        ...bowParts(view),
    ]
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const parts: PartDef[] = VIEWS.flatMap(viewParts)

const legs = (p: string) => [`${p}-foot-l`, `${p}-foot-r`, `${p}-shin-l`, `${p}-shin-r`, `${p}-thigh-l`, `${p}-thigh-r`]
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`]
const bow = (p: string) => [`${p}-bow-glow`, `${p}-bow`, `${p}-string-rest`, `${p}-string-half`, `${p}-string-full`]
const arrows = (p: string) => [`${p}-arrow-rest`, `${p}-arrow-half`, `${p}-arrow-full`]
const shotFx = (p: string) => [`${p}-release`, `${p}-volley`]

const drawOrder: SkinDef["drawOrder"] = {
    // Facing the camera: the bow is in front of him, the bow hand wraps the grip.
    front: ["f-shadow", "f-frost", ...legs("f"), "f-pelvis", "f-torso", "f-head", "f-hair", ...armR("f"), ...bow("f"), ...armL("f"), ...arrows("f"), ...shotFx("f")],
    // Facing away: the bow and the shots are beyond him, so behind him on screen; the hair is closest.
    back: ["b-shadow", ...shotFx("b"), ...bow("b"), ...arrows("b"), "b-frost", ...legs("b"), "b-pelvis", "b-torso", ...armL("b"), ...armR("b"), "b-head", "b-hair"],
    side: [
        "s-shadow",
        "s-frost",
        ...armR("s"),
        "s-foot-r",
        "s-shin-r",
        "s-thigh-r",
        "s-foot-l",
        "s-shin-l",
        "s-thigh-l",
        "s-pelvis",
        "s-torso",
        "s-head",
        "s-hair",
        ...bow("s"),
        ...armL("s"),
        // The arrow lies along the bow arm, over the glove.
        ...arrows("s"),
        ...shotFx("s"),
    ],
}

// --- Bow handling ------------------------------------------------------------------------------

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

/**
 * Two-bone reach: turns the upper and lower arm so the hand joint lands on `target` (or as close as
 * the arm allows), elbow bent downward. Rotations are set absolutely, whatever the pose had.
 */
function reach(pose: Pose, view: RigView, side: keyof typeof ARMS, target: Point): Pose {
    const [upper, lower, hand] = ARMS[side]
    const joints = RENO_RIG.joints[view]
    const world = solveSkeleton(RENO_RIG, pose, view)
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

/** Turns the bow (the `weapon` bone) to a world angle: 0 is upright with the belly toward -x; positive is clockwise. */
function aimBow(pose: Pose, view: RigView, angle: number): Pose {
    const handAngle = matrixAngle(solveSkeleton(RENO_RIG, setRotation(pose, view, "weapon", 0), view).get("handL")!)
    return setRotation(pose, view, "weapon", angle - handAngle)
}

/** Where the nock of a string state is, in frame pixels, for the bow of a pose. */
function nockPoint(pose: Pose, view: RigView, draw: BowDraw): Point {
    const matrix = partMatrix(RENO_RIG, solveSkeleton(RENO_RIG, pose, view), view, "weapon")
    return apply(matrix, renoBowRestPoint(view, { x: RENO_BOW.nock[draw], y: 0 }))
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

/** One archer pose: the body layers, then the bow held per view, the string state and the arrow. */
function archer(body: Pose, holds: Readonly<Record<RigView, BowHold>>, draw: BowDraw, options: { arrow?: boolean; effects?: Record<string, number> } = {}): Pose {
    let pose = layerPoses(posture, body)
    for (const view of VIEWS) {
        const hold = holds[view]
        pose = reach(pose, view, "L", hold.grip)
        pose = aimBow(pose, view, hold.angle)
        pose = reach(pose, view, "R", hold.drawHand ?? nockPoint(pose, view, draw))
    }
    const strings = Object.fromEntries((Object.keys(RENO_BOW.nock) as BowDraw[]).map((state) => [RENO_STRING_EFFECTS[state], state === draw ? 1 : 0]))
    const arrowsShown = Object.fromEntries((Object.keys(RENO_BOW.nock) as BowDraw[]).map((state) => [RENO_ARROW_EFFECTS[state], options.arrow && state === draw ? 1 : 0]))
    return layerPoses(pose, { effects: { release: 0, volley: 0, ...strings, ...arrowsShown, ...options.effects } })
}

// --- Poses -------------------------------------------------------------------------------------

/** Upright and proud: chest out, chin up in profile. */
const posture: Pose = { views: { side: { torso: { rot: 1 }, head: { rot: 2 } } } }

/** Same hold in the front and back views (the back view only draws the bow behind him). */
function sameFrontBack(hold: BowHold, side: BowHold): Readonly<Record<RigView, BowHold>> {
    return { front: hold, back: hold, side }
}

/**
 * Bow upright at his side, grip at shoulder height so the long bow clears the ground; the free hand
 * hangs by the hip. Used by idle, walk and the portrait.
 */
function carry(lift = 0, swing = 0): Readonly<Record<RigView, BowHold>> {
    return {
        front: { grip: { x: 17.5, y: 29.3 + lift }, angle: -4 + swing, drawHand: { x: 44, y: 42.5 + lift } },
        back: { grip: { x: 17.5, y: 29.3 + lift }, angle: -4 - swing, drawHand: { x: 44, y: 42.5 + lift } },
        side: { grip: { x: 24, y: 29.3 + lift }, angle: -8 + swing, drawHand: { x: 36.5, y: 41 + lift } },
    }
}

/** Springy, confident steps; the bow arm stays still (the bow hand keeps its grip point). */
export const RENO_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 28,
    knee: 30,
    bob: 1.1,
    lean: -3,
    armSwing: 20,
    frontArmSwing: 6,
    pelvisSway: 1.5,
    lift: 1.7,
    glow: 0.2,
}

/** Charged shot, aimed straight at the target. */
const AIM: Readonly<Record<RigView, BowHold>> = sameFrontBack({ grip: { x: 23.5, y: 29.3 }, angle: 0 }, { grip: { x: 20.5, y: 30 }, angle: -6 })
/** Quick shot: the bow canted forward, as in instinctive shooting. */
const CANT: Readonly<Record<RigView, BowHold>> = sameFrontBack({ grip: { x: 25.5, y: 31.5 }, angle: -34 }, { grip: { x: 21, y: 32 }, angle: -38 })

const lunge = (amount: number): Pose => ({
    views: {
        side: { pelvis: { x: -1.4 * amount }, torso: { rot: -8 * amount }, head: { rot: -3 * amount }, thighL: { rot: 14 * amount }, thighR: { rot: -12 * amount } },
        front: { torso: { y: 0.8 * amount } },
        back: { torso: { y: -0.6 * amount } },
    },
})
const settle = (amount: number): Pose => ({
    views: {
        side: { pelvis: { x: 1 * amount }, torso: { rot: 5 * amount }, head: { rot: 3 * amount }, thighL: { rot: 4 * amount }, thighR: { rot: -5 * amount } },
        front: { torso: { y: -0.8 * amount } },
        back: { torso: { y: -0.8 * amount } },
    },
})
const shift = (holds: Readonly<Record<RigView, BowHold>>, change: Partial<Record<RigView, Partial<BowHold> & { dx?: number; dy?: number; turn?: number }>>) =>
    Object.fromEntries(
        VIEWS.map((view) => {
            const hold = holds[view]
            const delta = change[view] ?? {}
            return [view, { grip: { x: hold.grip.x + (delta.dx ?? 0), y: hold.grip.y + (delta.dy ?? 0) }, angle: hold.angle + (delta.turn ?? 0), drawHand: delta.drawHand ?? hold.drawHand }]
        })
    ) as Record<RigView, BowHold>

/**
 * Ticks of the walk cycle (WALK_FRAMES long) that get their own pose; each is held until the next.
 * Fewer distinct frames keep the atlas with the long bow within the download budget, and the loop
 * keeps the LPC walk length. Contact and passing poses on both sides are kept.
 */
const RENO_WALK_TICKS: readonly number[] = [0, 2, 3, 5, 6, 8]

/** Distinct poses of the channel loop (held so the loop keeps CAST_FRAMES ticks). */
const RENO_CAST_POSES = 4

/** Channel loop: the bow held flat before his belt by both hands, the frost halo turning around him. */
function cast(index: number): Pose {
    const pulse = loopPulse(index, RENO_CAST_POSES)
    const lift = -1.2 * pulse
    const body: Pose = {
        bones: {
            torso: { y: -0.5 * pulse },
            fxAura: { rot: (360 / RENO_CAST_POSES) * index, sx: 0.86 + 0.16 * pulse, sy: 0.86 + 0.16 * pulse },
            shadow: { sx: 1.1, sy: 1.1 },
        },
        views: { side: { head: { rot: -4 } }, front: { head: { y: -0.3 * pulse } } },
    }
    return archer(
        body,
        {
            front: { grip: { x: 26.5, y: 39 + lift }, angle: 86, drawHand: { x: 37.5, y: 39.5 + lift } },
            back: { grip: { x: 26.5, y: 38 + lift }, angle: -86, drawHand: { x: 37.5, y: 38.5 + lift } },
            side: { grip: { x: 27, y: 38.5 + lift }, angle: 90, drawHand: { x: 33, y: 39.5 + lift } },
        },
        "rest",
        { effects: { glow: 0.7 + 0.3 * pulse, aura: 0.45 + 0.55 * pulse, bowGlow: 0.5 + 0.5 * pulse } }
    )
}

const poses: Record<string, Pose> = {
    idle_0: archer(idlePose(0, 0.25, {}), carry(0), "rest", { effects: { bowGlow: 0.25 } }),
    idle_1: archer(idlePose(0.8, 0.45, {}), carry(0.6, 1.5), "rest", { effects: { bowGlow: 0.4 } }),

    // Both shots start and end in the same guard (the bow raised, string free): one pose, so one atlas frame per direction.
    // Charged shot: from guard, nock, half draw, full draw and aim, release (impact), let the bow ring, back to guard.
    atk_guard: archer({}, shift(AIM, { front: { turn: -6 }, back: { turn: -6 }, side: { dx: 2, dy: 0.5, turn: -10 } }), "rest", { effects: { glow: 0.45, bowGlow: 0.3 } }),
    atk1_nock: archer(settle(0.4), AIM, "rest", { arrow: true, effects: { glow: 0.6, bowGlow: 0.45 } }),
    atk1_half: archer(settle(0.8), AIM, "half", { arrow: true, effects: { glow: 0.8, bowGlow: 0.7 } }),
    atk1_full: archer(settle(1), AIM, "full", { arrow: true, effects: { glow: 1, bowGlow: 1 } }),
    atk1_release: archer(lunge(1), shift(AIM, { side: { dx: -1 } }), "rest", { effects: { glow: 1, bowGlow: 1, release: 1 } }),
    atk1_follow: archer(lunge(0.8), shift(AIM, { front: { turn: 5 }, back: { turn: 5 }, side: { dx: -0.6, turn: 6 } }), "rest", { effects: { glow: 0.8, bowGlow: 0.6, release: 0.45 } }),

    // Quick shot: from guard, cant the bow forward, a short fast draw, a release that throws a volley of shards.
    atk2_cant: archer(settle(0.5), CANT, "rest", { arrow: true, effects: { glow: 0.7, bowGlow: 0.5 } }),
    atk2_snap: archer(settle(0.9), CANT, "half", { arrow: true, effects: { glow: 0.9, bowGlow: 0.8 } }),
    atk2_full: archer(settle(1), CANT, "full", { arrow: true, effects: { glow: 1, bowGlow: 1 } }),
    atk2_release: archer(lunge(1.1), shift(CANT, { side: { dx: -1, turn: -4 }, front: { turn: -4 }, back: { turn: -4 } }), "rest", { effects: { glow: 1, bowGlow: 1, volley: 1 } }),
    atk2_follow: archer(lunge(0.8), shift(CANT, { side: { dx: -0.5, turn: 8 }, front: { turn: 8 }, back: { turn: 8 } }), "rest", { effects: { glow: 0.7, bowGlow: 0.6, volley: 0.4 } }),
}

// Lunges keep the soles flat on the ground.
for (const name of Object.keys(poses)) if (name.startsWith("atk")) poses[name] = plantFeet(poses[name])
// The flat boot soles stay level through the stride; the bow stays upright and bobs with the step.
for (const [index, tick] of RENO_WALK_TICKS.entries()) {
    const swing = Math.sin((2 * Math.PI * tick) / WALK_FRAMES)
    poses[`walk_${index}`] = plantFeet(archer(walkPose(tick, WALK_FRAMES, RENO_WALK_STYLE), carry(0, 2 * swing), "rest", { effects: { bowGlow: 0.2 } }))
}
for (let index = 0; index < RENO_CAST_POSES; index++) poses[`cast_${index}`] = cast(index)

export const RENO_POSES: PoseLibrary = poses

/**
 * Timing of reno.png (`LPC_TIMING_REFERENCE` for the loops, the standard SVG cycle for the new
 * casting loop) with the impact moment of the class's own attack: 16 ticks per shot, released on
 * the eleventh (5/8 of the attack, like frame 6 of 8 on the thrust row), after a long draw.
 */
export const RENO_CLIPS: readonly ClipDef[] = [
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
        frames: RENO_WALK_TICKS.map((tick, index) => ({ pose: `walk_${index}`, hold: (RENO_WALK_TICKS[index + 1] ?? WALK_FRAMES) - tick })),
    },
    {
        action: "attacking1",
        frameRate: 16,
        frames: [
            { pose: "atk_guard" },
            { pose: "atk1_nock", hold: 3 },
            { pose: "atk1_half", hold: 3 },
            { pose: "atk1_full", hold: 3 },
            { pose: "atk1_release", hold: 3, impact: true },
            { pose: "atk1_follow", hold: 2 },
            { pose: "atk_guard" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 16,
        frames: [
            { pose: "atk_guard" },
            { pose: "atk2_cant", hold: 3 },
            { pose: "atk2_snap", hold: 3 },
            { pose: "atk2_full", hold: 3 },
            { pose: "atk2_release", hold: 3, impact: true },
            { pose: "atk2_follow", hold: 2 },
            { pose: "atk_guard" },
        ],
    },
    {
        action: "casting",
        frameRate: 8,
        // The standard casting loop length (CAST_FRAMES ticks) from fewer distinct poses: the long bow
        // makes every frame large, and the atlas has to stay within the download budget.
        frames: Array.from({ length: RENO_CAST_POSES }, (_, index) => ({ pose: `cast_${index}`, hold: index < CAST_FRAMES - RENO_CAST_POSES ? 2 : 1 })),
    },
]

/** Sampled from reno.png; the bow ice follows the gloves. */
export const RENO_PALETTE = {
    outline: "#1a0d18",
    hair: "#d8dcdc",
    hairShade: "#8b9498",
    skin: "#d38b59",
    skinShade: "#ae6b3f",
    top: "#c6eefd",
    topShade: "#9fbbcb",
    band: "#484e57",
    belt: "#31313e",
    ice: "#57cee4",
    iceEdge: "#2f7fae",
} as const

export const RENO_SKIN: SkinDef = {
    name: "reno",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/bow.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder,
    outline: { color: RENO_PALETTE.outline, alphaThreshold: 150 },
    palette: { ...RENO_PALETTE },
    clips: RENO_CLIPS,
    // The first idle pose in the front view (docs/creature-rig.md, "Portraits"), cropped wider than the
    // default so the upper limb and crystal tip of the bow stand beside the face; the lower limb leaves
    // through the bottom edge, away from the corners the round avatar cuts.
    portrait: { crop: { x: 11, y: 4, size: 36 } },
}
