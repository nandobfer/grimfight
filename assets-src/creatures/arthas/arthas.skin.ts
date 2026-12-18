/**
 * Arthas skin, rig and clips (GRI-57). GRI-90: he wields Frostmourne, a large two-handed runeblade
 * (owner decisions D1-D3): the main hand (`handL`, the `weapon` bone of `armedRig`) holds the grip
 * by the guard and the second hand (`handR`) holds it toward the pommel in every action and
 * direction. Every pose is built by `frostmourne`: the main hand reaches its grip point, the blade
 * turns to its world angle whatever the arm does, and the second hand reaches the grip
 * (`rig/bowHold.ts`, the two-bone reach shared with the archers). Grip points and angles are given over the
 * torso's rest frame, so the hold follows the breath, the walk and the lean of the body.
 */
import { armedRig, proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, DEFAULT_WALK_STYLE, layerPoses, loopPulse, plantFeet, WALK_FRAMES, walkPose } from "../rig/poses.ts"
import { aimWeapon, matrixAngle, reachArm } from "../rig/bowHold.ts"
import { apply, partMatrix, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BonePoseMap, ClipDef, PartDef, Point, Pose, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

export const ARTHAS_RIG = armedRig(proportionedHumanoidRig("humanoid-arthas", { shoulder: 1 }))

/** Frostmourne in sword space (defs.svg, `#ar-sword`): the main hand on the origin, the blade toward +y. Keep in sync with the art. */
export const ARTHAS_SWORD = {
    /** Where the second hand holds the grip, toward the pommel. */
    offHand: { x: 0, y: -5 } as Point,
    /** The wrapped grip, along the sword's axis: both hands hold it. */
    grip: { from: -7.6, to: 1.2 },
    /** Radius of a gauntlet closed on the grip (the hand art). */
    handRadius: 2,
    /** Pommel end and point of the blade. */
    pommel: { x: 0, y: -11 } as Point,
    point: { x: 0, y: 31.6 } as Point,
    /** Base of the blade, under the guard. */
    bladeBase: { x: 0, y: 3.6 } as Point,
    /** Outermost points of the art (pommel, guard wings, claws, widest blade, point): its silhouette. */
    outline: [
        { x: 0, y: -11 }, { x: -6.4, y: 0 }, { x: 6.4, y: 0 }, { x: -4.6, y: 6.6 }, { x: 4.6, y: 6.6 },
        { x: -3.1, y: 9 }, { x: 3.1, y: 9 }, { x: -2.8, y: 25.8 }, { x: 2.8, y: 25.8 }, { x: 0, y: 31.6 },
    ] as readonly Point[],
} as const

/** Sword-space point to the art's rest frame of a view (the weapon joint is the grip). */
export function arthasSwordRestPoint(view: RigView, point: Point): Point {
    const grip = ARTHAS_RIG.joints[view].weapon
    return { x: grip.x + point.x, y: grip.y + point.y }
}

/** Where a sword-space point lands in frame pixels of a view, for a pose. */
export function arthasSwordPoint(pose: Pose, view: RigView, point: Point): Point {
    const matrix = partMatrix(ARTHAS_RIG, solveSkeleton(ARTHAS_RIG, pose, view), view, "weapon")
    return apply(matrix, arthasSwordRestPoint(view, point))
}

const limbs = {
    "boot-l": "footL", "boot-r": "footR", "shin-l": "shinL", "shin-r": "shinR",
    "thigh-l": "thighL", "thigh-r": "thighR", pelvis: "pelvis", torso: "torso",
    "upperarm-l": "upperArmL", "forearm-l": "lowerArmL", "hand-l": "handL",
    "upperarm-r": "upperArmR", "forearm-r": "lowerArmR", "hand-r": "handR",
    sword: "weapon", hair: "head",
}
const views = ["front", "back", "side"] as const
const parts: PartDef[] = views.flatMap((view): PartDef[] => {
    const prefix = view[0]
    const body = Object.entries(view === "back" ? limbs : { ...limbs, head: "head", "hair-back": "head" })
        .map(([name, bone]): PartDef => ({ id: `${prefix}-${name}`, bone, view, layer: "body" }))
    return [
        ...body,
        { id: `${prefix}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${prefix}-sweep`, bone: "root", view, layer: "fx", effect: "sweep" },
        { id: `${prefix}-cleave`, bone: "root", view, layer: "fx", effect: "cleave" },
        { id: `${prefix}-runes`, bone: "weapon", view, layer: "fx", effect: "runes" },
        { id: `${prefix}-glint`, bone: "weapon", view, layer: "fx", effect: "glint" },
    ]
})

const legs = ["boot-r", "shin-r", "thigh-r", "boot-l", "shin-l", "thigh-l", "pelvis"]
const sword = ["sword", "runes", "glint"]
const order = (view: RigView, ids: string[]) => ids.map((id) => `${view[0]}-${id}`)

/** How Frostmourne is held in one view, over the torso's rest frame. */
export interface FrostmourneHold {
    /** Where the main hand (the grip by the guard) is. */
    grip: Point
    /** World angle of the blade: 0 hangs it down from the hand; positive turns it clockwise (180 is upright). */
    angle: number
}

const VIEWS: readonly RigView[] = ["front", "back", "side"]

/** One pose: the body, then both hands on Frostmourne in every view. */
function frostmourne(body: Pose, holds: Readonly<Record<RigView, FrostmourneHold>>, effects: Record<string, number> = {}): Pose {
    let pose = body
    for (const view of VIEWS) {
        const hold = holds[view]
        const torso = partMatrix(ARTHAS_RIG, solveSkeleton(ARTHAS_RIG, pose, view), view, "torso")
        const lean = matrixAngle(torso)
        pose = reachArm(ARTHAS_RIG, pose, view, "L", apply(torso, hold.grip))
        pose = aimWeapon(ARTHAS_RIG, pose, view, "weapon", "handL", hold.angle + lean)
        pose = reachArm(ARTHAS_RIG, pose, view, "R", arthasSwordPoint(pose, view, ARTHAS_SWORD.offHand))
    }
    return layerPoses(pose, { effects: { sweep: 0, cleave: 0, runes: 0, glint: 0, ...effects } })
}

/** A hold per view, nudged: grip offset and extra blade angle (used by the loops). */
function nudge(holds: Readonly<Record<RigView, FrostmourneHold>>, dx: number, dy: number, turn: number): Record<RigView, FrostmourneHold> {
    return Object.fromEntries(VIEWS.map((view) => [view, { grip: { x: holds[view].grip.x + dx, y: holds[view].grip.y + dy }, angle: holds[view].angle + turn }])) as Record<RigView, FrostmourneHold>
}

const body = (front: BonePoseMap, side: BonePoseMap, back: BonePoseMap = front): Pose => ({ views: { front, back, side } })

/** Low guard: Frostmourne lowered across the body, point toward the ground ahead, both hands on the grip. */
const GUARD: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 30.5, y: 36 }, angle: 60 },
    back: { grip: { x: 31, y: 30 }, angle: 150 },
    side: { grip: { x: 26.5, y: 35 }, angle: 150 },
}
/** Frostmourne raised high, before the blow. */
const RAISED: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 29.5, y: 30.5 }, angle: 150 },
    back: { grip: { x: 30, y: 27 }, angle: 170 },
    side: { grip: { x: 30, y: 22 }, angle: 200 },
}
/** Cocked farther back, the blade behind the head. */
const COCKED: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 30, y: 30.5 }, angle: 165 },
    back: { grip: { x: 30.5, y: 27 }, angle: 190 },
    side: { grip: { x: 31, y: 23 }, angle: 230 },
}
/** The downward cut lands: the blade low and ahead. */
const CUT: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 29.5, y: 35 }, angle: 70 },
    back: { grip: { x: 30, y: 31 }, angle: 100 },
    side: { grip: { x: 22, y: 35 }, angle: 70 },
}
const CUT_FOLLOW: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 30, y: 34 }, angle: 64 },
    back: { grip: { x: 30.5, y: 32 }, angle: 85 },
    side: { grip: { x: 23, y: 32 }, angle: 58 },
}
/** The level cleave lands: the blade swept wide at chest height. */
const CLEAVE: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 29, y: 33 }, angle: 82 },
    back: { grip: { x: 30, y: 30 }, angle: 120 },
    side: { grip: { x: 22, y: 32 }, angle: 95 },
}
const CLEAVE_FOLLOW: Record<RigView, FrostmourneHold> = {
    front: { grip: { x: 29.5, y: 34 }, angle: 70 },
    back: { grip: { x: 30.5, y: 31 }, angle: 105 },
    side: { grip: { x: 23, y: 33 }, angle: 80 },
}

const walkStyle = { ...DEFAULT_WALK_STYLE, stride: 19, knee: 22, bob: 0.65, lift: 1.5, armSwing: 5, pelvisSway: 0.65, glow: 0 }

const poses: Record<string, Pose> = {
    idle0: frostmourne({}, GUARD),
    idle1: frostmourne({ bones: { torso: { y: 0.7 } } }, nudge(GUARD, 0, 0.3, 1.5)),
    /** Portrait only (front view): Frostmourne held level across his chest, the blade leaving the crop by its side, not a corner. */
    portrait: frostmourne({}, { ...GUARD, front: { grip: { x: 30, y: 34 }, angle: 85 } }, { runes: 0.6 }),
    coil: frostmourne(
        body({ pelvis: { x: 1 }, torso: { rot: 7 } }, { pelvis: { x: 1.5 }, torso: { rot: 9 } }),
        COCKED,
        { glint: 0.65 },
    ),
    lift: frostmourne(body({ torso: { rot: -5 } }, { torso: { rot: 6 } }), RAISED, { glint: 0.85, runes: 0.5 }),
    cut: frostmourne(body({ pelvis: { x: -1.5 }, torso: { rot: -9 } }, { pelvis: { x: -2 }, torso: { rot: -12 } }), CUT, { sweep: 1, runes: 1 }),
    cutFollow: frostmourne(body({ pelvis: { x: -1 }, torso: { rot: -11 } }, { pelvis: { x: -1.5 }, torso: { rot: -10 } }), CUT_FOLLOW, { sweep: 0.36, runes: 0.5 }),
    cleave: frostmourne(body({ pelvis: { x: 1 }, torso: { rot: 10 } }, { pelvis: { x: -2 }, torso: { rot: -14 } }), CLEAVE, { cleave: 1, runes: 1 }),
    cleaveFollow: frostmourne(body({ pelvis: { x: 0.5 }, torso: { rot: 9 } }, { pelvis: { x: -1 }, torso: { rot: -9 } }), CLEAVE_FOLLOW, { cleave: 0.38, runes: 0.5 }),
}

for (const name of ["coil", "lift", "cut", "cutFollow", "cleave", "cleaveFollow"]) poses[name] = plantFeet(poses[name])
for (let index = 0; index < WALK_FRAMES; index++) {
    const sway = Math.sin((Math.PI * 2 * index) / WALK_FRAMES)
    poses[`walk${index}`] = frostmourne(walkPose(index, WALK_FRAMES, walkStyle), nudge(GUARD, 0, 0, 2 * sway))
}
for (let index = 0; index < CAST_FRAMES; index++) {
    const pulse = loopPulse(index, CAST_FRAMES)
    poses[`cast${index}`] = frostmourne(
        layerPoses(body({ torso: { rot: -5 } }, { torso: { rot: 6 } }), { bones: { torso: { y: -0.5 * pulse } } }),
        RAISED,
        { glint: 0.3 + 0.7 * pulse, runes: 0.35 + 0.65 * pulse },
    )
}

const attack = (action: "attacking1" | "attacking2", first: string, second: string, hit: string, follow: string): ClipDef => ({
    action, frameRate: 12, frames: [
        { pose: "idle0", hold: 2 }, { pose: first, hold: 2 }, { pose: second, hold: 2 },
        { pose: hit, impact: true, hold: 2 }, { pose: follow }, { pose: "idle1" },
    ],
})
export const ARTHAS_POSES = poses
export const ARTHAS_SKIN: SkinDef = {
    name: "arthas",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg", "parts/fx.svg"],
    parts,
    drawOrder: {
        // Facing the camera: Frostmourne before the body and behind the head (raised, it rises behind it instead of
        // hiding the face), the arms over it and both hands wrapped over the grip.
        front: order("front", ["shadow", ...legs, "hair-back", "torso", ...sword, "head", "hair", "upperarm-r", "forearm-r", "upperarm-l", "forearm-l", "hand-l", "hand-r", "sweep", "cleave"]),
        // From behind: the sword, the forearms and the hands are before him, hidden by the body; the blade shows past it.
        back: order("back", ["shadow", "sweep", "cleave", ...sword, "hand-l", "hand-r", "forearm-l", "forearm-r", ...legs, "torso", "upperarm-l", "upperarm-r", "hair"]),
        // In profile: the far hand behind the grip, the near arm over it.
        side: order("side", ["shadow", "upperarm-r", ...legs, "torso", "hair-back", "head", "hair", "forearm-r", "hand-r", ...sword, "upperarm-l", "forearm-l", "hand-l", "sweep", "cleave"]),
    },
    outline: { color: "#100e17", alphaThreshold: 150 },
    palette: { plate: "#2c2832", silver: "#d4d6de", ice: "#3fc4ff", skin: "#fbe4d2" },
    clips: [
        { action: "idle", frameRate: 3, frames: [{ pose: "idle0" }, { pose: "idle1" }] },
        { action: "walking", frameRate: 10, frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk${index}` })) },
        attack("attacking1", "lift", "coil", "cut", "cutFollow"),
        attack("attacking2", "coil", "lift", "cleave", "cleaveFollow"),
        { action: "casting", frameRate: 8, frames: Array.from({ length: CAST_FRAMES }, (_, index) => ({ pose: `cast${index}` })) },
    ],
    portrait: { pose: "portrait", crop: { x: 14, y: 9, size: 36 } },
}
