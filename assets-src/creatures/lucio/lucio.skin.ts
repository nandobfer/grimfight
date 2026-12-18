/**
 * Lucio skin, rig and clips (GRI-79): a gaunt plague lich on the humanoid rig with a staff (`weapon`
 * bone) in the right hand, the one on screen-right in the front and back views, as in lucio.svg.
 * Inspiration: an old necromancer long dead, tall and stern (owner feedback of GRI-74, "Face and
 * maturity" in docs/creature-rig.md): a narrow skull deep in a tall pointed hood, sunken slanted
 * sockets with a green ember and no highlight, a straight row of teeth, a slender build with long
 * bony fingers, and rounded, flowing cloth (tattered pointed hems on the robe and the bell sleeves).
 * Keeps the palette and kit of lucio.svg: bone skull, dark green hood with a purple rim, long green
 * robe with a purple sash and collar that hides his feet, dark green sleeves, and a black hooked staff
 * with a green orb rimmed in purple. His pose magic is the green and purple glow of lucio.svg, which
 * grows in three steps on the upper staff through the attacks and the casting and never shows while
 * he rests or walks. Art lives in ./parts/*.svg.
 *
 * Timing (SVG_TIMING_REFERENCE): the clips keep the loop lengths of lucio.svg and land each attack on
 * the same frame (8 ticks with the impact on the 5th, 6 ticks with the impact on the 4th). The
 * casting has exactly the 7 frames of lucio.svg, with no hold: the class plays it at its own rate
 * (`Lucio.playCastingAnimation`), so it lasts on screen as long as the SVG one. The staff keeps its
 * screen angle through every pose (`staffAt`, shared with Megumin and Yue).
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, idlePose, layerPoses, plantFeet, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import { staffAt } from "../rig/staff.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/** Hand that holds the staff: screen-right in the front and back views, the far hand in profile. */
export const LUCIO_STAFF_HAND = "handR"

/**
 * Tall and gaunt: narrower shoulders and hips, the hooded head higher and pushed a little forward in
 * profile, and long arms in the wide sleeves.
 */
export const LUCIO_PROPORTIONS = { shoulder: -0.5, hip: -1, headDrop: -3, headForward: -1, arm: 4 } as const
export const LUCIO_RIG = armedRig(proportionedHumanoidRig("humanoid-lucio", LUCIO_PROPORTIONS), LUCIO_STAFF_HAND)

/** Magic steps of lucio.svg (`lucio-magic-1/2/3`), one pose effect each. */
export const LUCIO_MAGIC_EFFECTS = ["magic1", "magic2", "magic3"] as const

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-hem-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-hem-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-hood`, bone: "head", view, layer: "body" },
        // From behind the hood hides the skull.
        ...(view === "back" ? [] : [{ id: `${p}-skull`, bone: "head", view, layer: "body" } satisfies PartDef]),
        { id: `${p}-staff`, bone: "weapon", view, layer: "body" },
        ...LUCIO_MAGIC_EFFECTS.map((effect, index): PartDef => ({ id: `${p}-magic-${index + 1}`, bone: "weapon", view, layer: "fx", effect })),
    ]
}

const parts: PartDef[] = [...viewParts("front"), ...viewParts("back"), ...viewParts("side")]

/** Kit every frame carries (the staff with its orb), checked by the tests on every pose. */
export const LUCIO_KIT_PARTS: Readonly<Record<RigView, readonly string[]>> = {
    front: ["f-staff"],
    back: ["b-staff"],
    side: ["s-staff"],
}

const arm = (p: string, side: "l" | "r") => [`${p}-upperarm-${side}`, `${p}-forearm-${side}`, `${p}-hand-${side}`]

// --- Poses -------------------------------------------------------------------------------------

type Tilt = Readonly<Record<RigView, number>>
type Magic = 0 | 1 | 2 | 3

/** Every Lucio pose: the staff in his right hand at `tilt` degrees on screen, and one magic step lit (or none). */
function staff(pose: Pose, tilt: Tilt, magic: Magic = 0): Pose {
    const effects = Object.fromEntries(LUCIO_MAGIC_EFFECTS.map((effect, index) => [effect, index + 1 === magic ? 1 : 0]))
    return staffAt(layerPoses(pose, { effects }), tilt, LUCIO_STAFF_HAND)
}

function frontBack(map: BonePoseMap): { front: BonePoseMap; back: BonePoseMap } {
    return { front: map, back: map }
}

/**
 * Resting grip, as lucio.svg holds him: sleeves hanging a little outward in front and back, and in
 * profile the far (staff) arm reaching ahead so the staff stands before him.
 */
const HOLD_ARMS: Pose["views"] = {
    ...frontBack({ upperArmL: { rot: 10 }, lowerArmL: { rot: -4 }, upperArmR: { rot: -6 }, lowerArmR: { rot: 4 } }),
    side: { upperArmL: { rot: 8 }, lowerArmL: { rot: 10 }, upperArmR: { rot: 44 }, lowerArmR: { rot: 24 } },
}

/** Staff angles of lucio.svg: leaning out in front, in toward the hood from behind, ahead of him in profile. */
const STAFF_REST: Tilt = { front: 8, back: -7, side: -14 }

/** A slow glide: the robe hides the steps, so they are short and the body barely bounces. */
export const LUCIO_WALK_STYLE: WalkStyle = {
    ...DEFAULT_WALK_STYLE,
    stride: 16,
    knee: 14,
    bob: 0.7,
    lean: -2,
    armSwing: 10,
    frontArmSwing: 4,
    pelvisSway: 2,
    lift: 1,
    glow: 0,
}

function walk(index: number, count: number): Pose {
    const swing = Math.sin((Math.PI * 2 * index) / count)
    const base = walkPose(index, count, LUCIO_WALK_STYLE)
    // In profile the staff arm stays ahead (lucio.svg); the walk only rocks it a little.
    const sideStaffArm = 44 - (LUCIO_WALK_STYLE.armSwing * swing - 2) + 4 * swing
    const pose = layerPoses(base, { views: { side: { upperArmR: { rot: sideStaffArm }, lowerArmR: { rot: 16 } } } })
    return staff(plantFeet(pose), { front: 8 + 2 * swing, back: -7 - 2 * swing, side: -14 + 3 * swing })
}

/** One attack or casting step: body lean (`torso` rotation), staff-arm lift and staff angle per view. */
interface Step {
    lift: number
    front: { torso: number; upper: number; lower: number }
    back: { torso: number; upper: number; lower: number }
    side: { torso: number; upper: number; lower: number }
    tilt: Tilt
    magic: Magic
}

function step({ lift, front, back, side, tilt, magic }: Step): Pose {
    return staff(
        plantFeet({
            bones: { torso: { y: lift } },
            views: {
                front: { torso: { rot: front.torso }, upperArmR: { rot: front.upper }, lowerArmR: { rot: front.lower }, upperArmL: { rot: 12 }, lowerArmL: { rot: -6 } },
                back: { torso: { rot: back.torso }, upperArmR: { rot: back.upper }, lowerArmR: { rot: back.lower }, upperArmL: { rot: 12 }, lowerArmL: { rot: -6 } },
                side: { torso: { rot: side.torso }, upperArmR: { rot: side.upper }, lowerArmR: { rot: side.lower }, upperArmL: { rot: 12 }, lowerArmL: { rot: 14 } },
            },
        }),
        tilt,
        magic
    )
}

const IDLE_REST = idlePose(0, 0, HOLD_ARMS)

/**
 * Gathering (anticipation): he rears back and lifts the staff upright while the glow grows on it. In
 * profile the staff stays ahead of him, never across the hood.
 */
const GATHER_1: Step = {
    lift: -0.5,
    front: { torso: 3, upper: -14, lower: -4 },
    back: { torso: -3, upper: -8, lower: 4 },
    side: { torso: 2, upper: 40, lower: 22 },
    tilt: { front: 4, back: -9, side: -16 },
    magic: 1,
}
const GATHER_2: Step = {
    lift: -1,
    front: { torso: 5, upper: -24, lower: -8 },
    back: { torso: -5, upper: -12, lower: 4 },
    side: { torso: 4, upper: 37, lower: 20 },
    tilt: { front: 0, back: -11, side: -16 },
    magic: 2,
}
const GATHER_3: Step = {
    lift: -1.5,
    front: { torso: 7, upper: -30, lower: -10 },
    back: { torso: -6, upper: -16, lower: 4 },
    side: { torso: 6, upper: 34, lower: 18 },
    tilt: { front: -4, back: -13, side: -16 },
    magic: 2,
}
/** Release: he leans into the target and the staff swings at it, the glow at its peak. */
const RELEASE: Step = {
    lift: 0.5,
    front: { torso: -4, upper: -2, lower: 12 },
    back: { torso: 4, upper: -20, lower: -6 },
    side: { torso: -7, upper: 46, lower: 24 },
    tilt: { front: 13, back: 2, side: -19 },
    magic: 3,
}
const FOLLOW: Step = {
    lift: 0.3,
    front: { torso: -3, upper: -2, lower: 10 },
    back: { torso: 3, upper: -16, lower: -4 },
    side: { torso: -5, upper: 45, lower: 24 },
    tilt: { front: 12, back: 0, side: -18 },
    magic: 2,
}
const SETTLE: Step = {
    lift: 0,
    front: { torso: -1, upper: -4, lower: 6 },
    back: { torso: 1, upper: -10, lower: 0 },
    side: { torso: -3, upper: 45, lower: 24 },
    tilt: { front: 11, back: -4, side: -17 },
    magic: 1,
}

/** Channel step of lucio.svg's casting row: the staff raised, the glow growing to its peak and fading. */
function channel(index: number): Pose {
    const magic = ([0, 1, 2, 3, 2, 1, 0] as const)[index]
    const reach = [0, 0.4, 0.75, 1, 0.75, 0.4, 0][index]
    return step({
        lift: -reach,
        front: { torso: 4 * reach, upper: -6 - 26 * reach, lower: 4 - 12 * reach },
        back: { torso: -4 * reach, upper: -6 - 20 * reach, lower: 4 - 4 * reach },
        side: { torso: 4 * reach, upper: 44 - 8 * reach, lower: 24 - 6 * reach },
        tilt: { front: 8 - 10 * reach, back: -7 - 6 * reach, side: -14 - 2 * reach },
        magic,
    })
}

const poses: Record<string, Pose> = {
    idle_0: staff(IDLE_REST, STAFF_REST),
    idle_1: staff(idlePose(1, 0, HOLD_ARMS), { front: 7, back: -6, side: -9 }),

    // First attack (8 ticks, as lucio.svg): the glow gathers on the staff for three ticks while he
    // draws it back, peaks as he leans in and swings it at the target, then fades as he settles.
    // Both attacks start and end on the resting pose itself, so the atlas shares those frames with idle.
    atk1_ready: staff(IDLE_REST, STAFF_REST),
    atk1_gather: step(GATHER_1),
    atk1_charge: step(GATHER_2),
    atk1_draw: step(GATHER_3),
    atk1_release: step(RELEASE),
    atk1_follow: step(FOLLOW),
    atk1_settle: step(SETTLE),
    atk1_recover: staff(IDLE_REST, STAFF_REST),

    // Second attack (6 ticks): a quicker gather, the same release, and back to rest.
    atk2_ready: staff(IDLE_REST, STAFF_REST),
    atk2_gather: step(GATHER_1),
    atk2_charge: step(GATHER_3),
    atk2_release: step({ ...RELEASE, side: { torso: -8, upper: 48, lower: 24 }, tilt: { front: 14, back: 4, side: -21 } }),
    atk2_follow: step(FOLLOW),
    atk2_recover: staff(IDLE_REST, STAFF_REST),
}

for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = walk(index, WALK_FRAMES)
for (let index = 0; index < CAST_FRAMES; index++) poses[`cast_${index}`] = channel(index)

export const LUCIO_POSES: PoseLibrary = poses

/** Same timing rules as the humanoid clips: loop lengths and impact frames of lucio.svg. */
export const LUCIO_CLIPS: readonly ClipDef[] = [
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
            { pose: "atk1_gather" },
            { pose: "atk1_charge" },
            { pose: "atk1_draw" },
            { pose: "atk1_release", impact: true },
            { pose: "atk1_follow" },
            { pose: "atk1_settle" },
            { pose: "atk1_recover" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 12,
        frames: [
            { pose: "atk2_ready" },
            { pose: "atk2_gather" },
            { pose: "atk2_charge" },
            { pose: "atk2_release", impact: true },
            { pose: "atk2_follow" },
            { pose: "atk2_recover" },
        ],
    },
    {
        // One frame per pose and no hold: `Lucio` plays this clip at its own rate, so its frame count
        // (the 7 of lucio.svg) sets how long the casting lasts on screen.
        action: "casting",
        frameRate: 8,
        frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })),
    },
]

export const LUCIO_SKIN: SkinDef = {
    name: "lucio",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // lucio.svg (lucio-down): robe, sleeves, hood and skull, then the staff in front, held by the right hand.
        front: [
            "f-shadow",
            "f-hem-l",
            "f-hem-r",
            "f-skirt",
            "f-torso",
            ...arm("f", "l"),
            "f-upperarm-r",
            "f-forearm-r",
            "f-hood",
            "f-skull",
            "f-staff",
            "f-hand-r",
            "f-magic-1",
            "f-magic-2",
            "f-magic-3",
        ],
        // lucio.svg (lucio-up): the staff behind the robe; the hood hides the head.
        back: ["b-shadow", "b-staff", "b-hem-l", "b-hem-r", "b-skirt", "b-torso", ...arm("b", "l"), ...arm("b", "r"), "b-hood", "b-magic-1", "b-magic-2", "b-magic-3"],
        // Far (staff) arm behind the robe; the staff stands ahead of him, behind the hood as in
        // lucio.svg (lucio-left), gripped by the far hand; then the near arm.
        side: [
            "s-shadow",
            "s-upperarm-r",
            "s-forearm-r",
            "s-hem-r",
            "s-hem-l",
            "s-skirt",
            "s-torso",
            "s-staff",
            "s-hand-r",
            "s-hood",
            "s-skull",
            ...arm("s", "l"),
            "s-magic-1",
            "s-magic-2",
            "s-magic-3",
        ],
    },
    outline: { color: "#101014", alphaThreshold: 150 },
    palette: {
        outline: "#101014",
        robeLight: "#2f6b45",
        robe: "#173b27",
        robeDark: "#0b1f16",
        sleeve: "#123320",
        trim: "#6b3fa0",
        boneLight: "#f2ead0",
        bone: "#d8d0b3",
        boneDark: "#8f876d",
        staff: "#111116",
        orb: "#66ff99",
        magic: "#d7ffd9",
        spark: "#b78cff",
    },
    clips: LUCIO_CLIPS,
    // Head, shoulders and chest down to the purple sash, centered on the face (crop of idle_0, front view);
    // the staff passes along the right edge and the four corners stay clear for the round avatar.
    portrait: { crop: { x: 15, y: 3, size: 34 } },
}
