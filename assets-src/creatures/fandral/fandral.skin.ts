/**
 * Fandral skin, rig and clips (GRI-69): the black fire cat of `fandral.svg`, the first quadruped on
 * the rig. Its rig is local to this skin (like Lizwan's ponytail bone), so the humanoid skeleton and
 * every other creature stay unchanged. The art in ./parts/*.svg is the legacy art itself (black fur,
 * fire paws, flaming tail, fire eyes, ember rune), two pixels lower so the paws stand on the feet
 * line, with the contour of the rig.
 *
 * The humanoid pose helpers (`walkPose`, `idlePose`, `plantFeet`) work on thighs, shins and feet, so
 * the cat has its own: a diagonal trot and `plantPaws`, the single ground compensation every derived
 * pose goes through.
 *
 * Clips keep fandral.svg clip by clip (`SvgSpritesheetLayout`):
 *
 * | Clip       | Legacy frames | Atlas frames | Impact | Legacy content                              |
 * | ---------- | ------------- | ------------ | ------ | ------------------------------------------- |
 * | idle       | 2             | 2            | -      | breath: body, head and tail rise 1 px       |
 * | walking    | 9             | 9            | -      | steps with the paw flames                   |
 * | attacking1 | 8             | 8            | 5      | crouch x2, reach x2, fire claw, reach, idle |
 * | attacking2 | 6             | 6            | 4      | idle, coil, wind, tail whip, idle x2        |
 * | casting    | 7             | 7            | -      | fire ring growing and fading                |
 *
 * Kit kept in every frame of every clip: the four paw flames, the tail flame, the fire eyes (front
 * and side) and the ember rune. The fire claw, the tail sweep, the step flames and the ring are pose
 * effects, as in the legacy frames that show them.
 */
import { layerPoses, WALK_FRAMES } from "../rig/poses.ts"
import { HUMANOID_FEET, HUMANOID_FRAME_SIZE } from "../rig/humanoid.ts"
import { apply, solveSkeleton } from "../../../scripts/creature-rig/skeleton.ts"
import type { BoneDef, BonePose, BonePoseMap, ClipDef, PartDef, Point, Pose, PoseLibrary, RigDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

const VIEWS: readonly RigView[] = ["front", "back", "side"]

/** Ground contact of the paws: the shadow center of fandral.svg, as for every creature. */
export const FANDRAL_FEET: Point = HUMANOID_FEET

/** Paws and the leg bone above each one: the ground compensation moves the leg, never the paw. */
export const FANDRAL_PAW_LEGS = {
    forePawL: "foreLegL",
    forePawR: "foreLegR",
    hindPawL: "hindLegL",
    hindPawR: "hindLegR",
} as const

export type FandralPaw = keyof typeof FANDRAL_PAW_LEGS

export const FANDRAL_PAWS = Object.keys(FANDRAL_PAW_LEGS) as FandralPaw[]

const BONES: readonly BoneDef[] = [
    { name: "root" },
    { name: "shadow", parent: "root" },
    { name: "fxAura", parent: "root" },
    { name: "fxClaw", parent: "root" },
    { name: "fxTail", parent: "root" },
    { name: "pelvis", parent: "root" },
    { name: "tailBase", parent: "pelvis" },
    { name: "tailTip", parent: "tailBase" },
    { name: "hindLegL", parent: "pelvis" },
    { name: "hindPawL", parent: "hindLegL" },
    { name: "hindLegR", parent: "pelvis" },
    { name: "hindPawR", parent: "hindLegR" },
    { name: "torso", parent: "pelvis" },
    { name: "foreLegL", parent: "torso" },
    { name: "forePawL", parent: "foreLegL" },
    { name: "foreLegR", parent: "torso" },
    { name: "forePawR", parent: "foreLegR" },
    { name: "head", parent: "torso" },
]

const shared: Record<string, Point> = { root: FANDRAL_FEET, shadow: FANDRAL_FEET }

/** Joints in frame pixels of the rest pose (the legacy idle frame, two pixels lower). */
export const FANDRAL_RIG: RigDef = {
    name: "feline-fandral",
    frameSize: HUMANOID_FRAME_SIZE,
    bones: BONES,
    rootBone: "root",
    joints: {
        // Sitting cat facing the camera: front paws near (low), hind paws far, behind the body.
        front: {
            ...shared,
            fxAura: { x: 32, y: 36 },
            fxClaw: { x: 33, y: 46 },
            fxTail: { x: 48, y: 48 },
            pelvis: { x: 32, y: 48 },
            tailBase: { x: 43, y: 38 },
            tailTip: { x: 45, y: 19 },
            hindLegL: { x: 25, y: 35 },
            hindPawL: { x: 25, y: 39 },
            hindLegR: { x: 39, y: 35 },
            hindPawR: { x: 39, y: 39 },
            torso: { x: 32, y: 40 },
            foreLegL: { x: 23, y: 44 },
            forePawL: { x: 23, y: 50 },
            foreLegR: { x: 41, y: 44 },
            forePawR: { x: 41, y: 50 },
            head: { x: 32, y: 34 },
        },
        // Seen from behind: the hind paws are the near pair, the front paws the far one.
        back: {
            ...shared,
            fxAura: { x: 32, y: 31 },
            fxClaw: { x: 32, y: 32 },
            fxTail: { x: 16, y: 24 },
            pelvis: { x: 32, y: 48 },
            tailBase: { x: 21, y: 40 },
            tailTip: { x: 22, y: 18 },
            hindLegL: { x: 23, y: 44 },
            hindPawL: { x: 23, y: 50 },
            hindLegR: { x: 41, y: 44 },
            hindPawR: { x: 41, y: 50 },
            torso: { x: 32, y: 40 },
            foreLegL: { x: 25, y: 35 },
            forePawL: { x: 25, y: 39 },
            foreLegR: { x: 39, y: 35 },
            forePawR: { x: 39, y: 39 },
            head: { x: 32, y: 32 },
        },
        // Profile facing left: `L` paws are the near ones, `R` the far ones behind the body.
        side: {
            ...shared,
            fxAura: { x: 27, y: 34 },
            fxClaw: { x: 12, y: 42 },
            fxTail: { x: 15, y: 24 },
            pelvis: { x: 42, y: 44 },
            tailBase: { x: 47, y: 39 },
            tailTip: { x: 47, y: 20 },
            hindLegL: { x: 42, y: 46 },
            hindPawL: { x: 43, y: 52 },
            hindLegR: { x: 40, y: 41 },
            hindPawR: { x: 40, y: 45 },
            torso: { x: 28, y: 42 },
            foreLegL: { x: 25, y: 46 },
            forePawL: { x: 25, y: 52 },
            foreLegR: { x: 22, y: 40 },
            forePawR: { x: 22, y: 44 },
            head: { x: 27, y: 33 },
        },
    },
}

function parentOf(bone: string): string {
    const parent = FANDRAL_RIG.bones.find((entry) => entry.name === bone)?.parent
    if (!parent) throw new Error(`Bone "${bone}" has no parent`)
    return parent
}

/**
 * Ground compensation (the only one): every support paw goes back to its rest height in every view,
 * through the leg above it, so a crouch, a lunge or a breath never sinks a paw below the feet line
 * nor lifts it off the ground. Paws outside `support` (a striking or stepping paw) keep exactly the
 * offset and angle their pose gives them.
 */
export function plantPaws(pose: Pose, support: readonly FandralPaw[]): Pose {
    const views: Partial<Record<RigView, BonePoseMap>> = {}
    for (const view of VIEWS) {
        const world = solveSkeleton(FANDRAL_RIG, pose, view)
        const corrections: Record<string, BonePose> = {}
        for (const paw of support) {
            const leg = FANDRAL_PAW_LEGS[paw]
            const dy = apply(world.get(paw)!, { x: 0, y: 0 }).y - FANDRAL_RIG.joints[view][paw].y
            if (Math.abs(dy) < 1e-9) continue
            // The leg offset lives in its parent's frame: map the world correction (0, -dy) into it.
            const [a, b, c, d] = world.get(parentOf(leg))!
            const det = a * d - b * c
            corrections[leg] = { x: (c * dy) / det, y: (-a * dy) / det }
        }
        if (Object.keys(corrections).length > 0) views[view] = corrections
    }
    return layerPoses(pose, { views })
}

/** Support paws of every pose: the paws `plantPaws` keeps on the ground. The others are lifted. */
export const FANDRAL_POSE_SUPPORT: Record<string, readonly FandralPaw[]> = {}

const poses: Record<string, Pose> = {}

function define(name: string, pose: Pose, support: readonly FandralPaw[] = FANDRAL_PAWS): void {
    FANDRAL_POSE_SUPPORT[name] = support
    poses[name] = plantPaws(pose, support)
}

const CLAW_SUPPORT: readonly FandralPaw[] = ["forePawR", "hindPawL", "hindPawR"]

// --- Idle: the legacy breath (body, head and tail one pixel up, paws on the ground) ----------------
define("idle_0", {})
define("idle_1", { bones: { pelvis: { y: -1 } } })

// --- Walk: a diagonal trot (near fore + far hind, then far fore + near hind) ------------------------
const STRIDE = 1.5
const PAW_LIFT = 2.2
const PAIR_A: readonly FandralPaw[] = ["forePawL", "hindPawR"]
const PAIR_B: readonly FandralPaw[] = ["forePawR", "hindPawL"]

function walk(index: number): { pose: Pose; support: FandralPaw[] } {
    const phase = (2 * Math.PI * index) / WALK_FRAMES
    const swing = Math.sin(phase)
    const liftA = Math.max(0, swing) * PAW_LIFT
    const liftB = Math.max(0, -swing) * PAW_LIFT
    const reach = Math.cos(phase) * STRIDE
    const bones: Record<string, BonePose> = { pelvis: { y: -0.8 * Math.abs(swing) } }
    const side: Record<string, BonePose> = { tailBase: { rot: 6 * swing } }
    const frontBack: Record<string, BonePose> = { tailBase: { rot: 5 * swing } }
    for (const paw of PAIR_A) {
        bones[paw] = { y: -liftA }
        side[paw] = { x: -reach }
    }
    for (const paw of PAIR_B) {
        bones[paw] = { y: -liftB }
        side[paw] = { x: reach }
    }
    const support = FANDRAL_PAWS.filter((paw) => (PAIR_A.includes(paw) ? liftA : liftB) === 0)
    return {
        pose: { bones, views: { side, front: frontBack, back: { tailBase: { rot: -5 * swing } } }, effects: { stepA: liftA > 0 ? 1 : 0, stepB: liftB > 0 ? 1 : 0 } },
        support,
    }
}

for (let index = 0; index < WALK_FRAMES; index++) {
    const { pose, support } = walk(index)
    define(`walk_${index}`, pose, support)
}

// --- First attack: the fire claw. Crouch back on the haunches, reach, then the near fore paw rakes
// forward with the fire trail (legacy prep, swing, impact). -------------------------------------
define("atk1_crouch", {
    bones: { pelvis: { y: 1 } },
    views: {
        side: { pelvis: { x: 3 }, tailBase: { rot: -4 } },
        front: { head: { y: 0.5 } },
        back: { head: { y: 0.5 } },
    },
})
define(
    "atk1_reach",
    {
        bones: { pelvis: { y: -1 }, forePawL: { y: -3 } },
        views: {
            side: { pelvis: { x: -2 }, head: { x: -2, y: -1 }, tailBase: { rot: -10 }, forePawL: { x: -2 } },
            front: { head: { y: -2 }, tailBase: { rot: -8 } },
            back: { head: { y: -1 }, tailBase: { rot: 10 } },
        },
        effects: { stepA: 1 },
    },
    CLAW_SUPPORT
)
define(
    "atk1_slash",
    {
        bones: { pelvis: { y: -0.5 }, forePawL: { y: -2 } },
        views: {
            side: { pelvis: { x: -2 }, head: { x: -4, y: -1 }, forePawL: { x: -5 } },
            front: { head: { y: -1 }, forePawL: { x: 1 } },
            back: { head: { y: -1 } },
        },
        effects: { slash: 1, stepA: 1 },
    },
    CLAW_SUPPORT
)
define(
    "atk1_follow",
    {
        bones: { forePawL: { y: -1 } },
        views: {
            side: { pelvis: { x: -1 }, head: { x: -2 }, forePawL: { x: -3 } },
            front: { head: { y: -0.5 } },
            back: { head: { y: -0.5 } },
        },
        effects: { slash: 0.45 },
    },
    CLAW_SUPPORT
)

// --- Second attack: the tail whip. The tail coils away from the target, winds further, then lashes
// through with the fire sweep (legacy prep, swing, tail hit). -----------------------------------
define("atk2_coil", {
    bones: { pelvis: { y: 1 } },
    views: { side: { tailBase: { rot: -12 } }, front: { tailBase: { rot: -10 } }, back: { tailBase: { rot: 10 } } },
})
define("atk2_wind", {
    bones: { pelvis: { y: -0.5 } },
    views: {
        side: { pelvis: { x: 1 }, head: { x: -1 }, tailBase: { rot: -18 } },
        front: { tailBase: { rot: -14 } },
        back: { tailBase: { rot: 14 } },
    },
})
// In profile the legacy sweep shows beyond the head, on the target's side: it is pushed out from
// behind the head so the lash reads.
define("atk2_whip", {
    views: {
        side: { pelvis: { x: -1 }, head: { x: -1 }, tailBase: { rot: 16 }, fxTail: { x: -4, y: -1 } },
        front: { tailBase: { rot: 18 } },
        back: { tailBase: { rot: -18 } },
    },
    effects: { tailArc: 1 },
})
define("atk2_follow", {
    bones: { pelvis: { y: -1 } },
    views: { side: { tailBase: { rot: 8 }, fxTail: { x: -5, y: -1 } }, front: { tailBase: { rot: 8 } }, back: { tailBase: { rot: -8 } } },
    effects: { tailArc: 0.4 },
})

// --- Casting: the legacy fire ring (no ring, ring, ring, larger ring, ring, no ring, rest). --------
const RING_GROWTH = 1.15
define("cast_ring", { bones: { pelvis: { y: -1 } }, effects: { ring: 1 } })
define("cast_flare", {
    bones: { fxAura: { sx: RING_GROWTH, sy: RING_GROWTH } },
    views: { side: { fxAura: { x: -1.2, y: 1.1 } } },
    effects: { ring: 1 },
})

export const FANDRAL_POSES: PoseLibrary = poses

/** Loop rates are those of the legacy rows (`svgSpritesheetFrameRate`), so every loop lasts the same. */
export const FANDRAL_CLIPS: readonly ClipDef[] = [
    {
        action: "idle",
        frameRate: 3,
        frames: [{ pose: "idle_0" }, { pose: "idle_1" }],
    },
    {
        action: "walking",
        frameRate: 10,
        frames: Array.from({ length: WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })),
    },
    {
        action: "attacking1",
        frameRate: 9,
        frames: [
            { pose: "atk1_crouch", hold: 2 },
            { pose: "atk1_reach", hold: 2 },
            { pose: "atk1_slash", impact: true },
            { pose: "atk1_follow" },
            { pose: "idle_1" },
            { pose: "idle_0" },
        ],
    },
    {
        action: "attacking2",
        frameRate: 7,
        frames: [{ pose: "idle_0" }, { pose: "atk2_coil" }, { pose: "atk2_wind" }, { pose: "atk2_whip", impact: true }, { pose: "atk2_follow" }, { pose: "idle_0" }],
    },
    {
        action: "casting",
        frameRate: 8,
        frames: [
            { pose: "idle_0" },
            { pose: "cast_ring" },
            { pose: "cast_ring" },
            { pose: "cast_flare" },
            { pose: "cast_ring" },
            { pose: "idle_0" },
            { pose: "idle_0" },
        ],
    },
]

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Parts present in every frame of every clip, per view (the kit). */
export function fandralKitParts(view: RigView): string[] {
    const p = VIEW_PREFIX[view]
    const kit = [`${p}-tail-flame`, `${p}-rune`, ...FANDRAL_PAWS.map((paw) => `${p}-${pawPartName(paw)}-flame`)]
    return view === "back" ? kit : [...kit, `${p}-eyes`]
}

function pawPartName(paw: FandralPaw): string {
    return `${paw.startsWith("fore") ? "forepaw" : "hindpaw"}-${paw.endsWith("L") ? "l" : "r"}`
}

/** Step flames: the larger flame of a stepping paw, on the paw of its diagonal pair in each view. */
const STEP_PAWS: Record<RigView, { a: FandralPaw; b: FandralPaw }> = {
    front: { a: "forePawL", b: "forePawR" },
    back: { a: "hindPawR", b: "hindPawL" },
    side: { a: "forePawL", b: "hindPawL" },
}

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    const parts: PartDef[] = [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-ring`, bone: "fxAura", view, layer: "fx", effect: "ring" },
        { id: `${p}-slash`, bone: "fxClaw", view, layer: "fx", effect: "slash" },
        { id: `${p}-tail-arc`, bone: "fxTail", view, layer: "fx", effect: "tailArc" },
        { id: `${p}-tail`, bone: "tailBase", view, layer: "body" },
        { id: `${p}-tail-flame`, bone: "tailTip", view, layer: "fx" },
        { id: `${p}-body`, bone: "torso", view, layer: "body" },
        { id: `${p}-rune`, bone: "torso", view, layer: "fx" },
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        // Step flames follow the paw whose pair is lifted: `${p}-step-a` belongs to the pair-A paw of the view.
        { id: `${p}-step-a`, bone: STEP_PAWS[view].a, view, layer: "fx", effect: PAIR_A.includes(STEP_PAWS[view].a) ? "stepA" : "stepB" },
        { id: `${p}-step-b`, bone: STEP_PAWS[view].b, view, layer: "fx", effect: PAIR_A.includes(STEP_PAWS[view].b) ? "stepA" : "stepB" },
    ]
    for (const paw of FANDRAL_PAWS) {
        parts.push({ id: `${p}-${pawPartName(paw)}`, bone: paw, view, layer: "body" })
        parts.push({ id: `${p}-${pawPartName(paw)}-flame`, bone: paw, view, layer: "fx" })
    }
    if (view !== "back") parts.push({ id: `${p}-eyes`, bone: "head", view, layer: "fx" })
    return parts
}

const parts: PartDef[] = VIEWS.flatMap(viewParts)

const paw = (p: string, name: string) => [`${p}-${name}`, `${p}-${name}-flame`]

export const FANDRAL_SKIN: SkinDef = {
    name: "fandral",
    sources: ["parts/defs.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Legacy order (shadow, tail, paws, body, head). The claw rakes toward the camera, so its
        // trail is drawn over the cat instead of behind it.
        front: [
            "f-shadow",
            "f-ring",
            "f-tail-arc",
            "f-tail",
            "f-tail-flame",
            ...paw("f", "hindpaw-l"),
            ...paw("f", "hindpaw-r"),
            ...paw("f", "forepaw-l"),
            ...paw("f", "forepaw-r"),
            "f-step-a",
            "f-step-b",
            "f-body",
            "f-rune",
            "f-head",
            "f-eyes",
            "f-slash",
        ],
        // Facing away: the claw lands beyond the head, behind the cat.
        back: [
            "b-shadow",
            "b-slash",
            "b-ring",
            "b-tail-arc",
            "b-tail",
            "b-tail-flame",
            ...paw("b", "forepaw-l"),
            ...paw("b", "forepaw-r"),
            ...paw("b", "hindpaw-l"),
            ...paw("b", "hindpaw-r"),
            "b-step-a",
            "b-step-b",
            "b-body",
            "b-rune",
            "b-head",
        ],
        side: [
            "s-shadow",
            "s-ring",
            "s-tail-arc",
            "s-tail",
            "s-tail-flame",
            ...paw("s", "forepaw-r"),
            ...paw("s", "hindpaw-r"),
            ...paw("s", "forepaw-l"),
            ...paw("s", "hindpaw-l"),
            "s-step-a",
            "s-step-b",
            "s-body",
            "s-rune",
            "s-head",
            "s-eyes",
            "s-slash",
        ],
    },
    outline: { color: "#05060a", alphaThreshold: 150 },
    palette: {
        outline: "#05060a",
        furLight: "#303449",
        fur: "#121622",
        furDark: "#06070d",
        paw: "#0b0d14",
        fireLight: "#fff4a3",
        fire: "#f97316",
        fireDark: "#b91c1c",
        eye: "#fb923c",
    },
    clips: FANDRAL_CLIPS,
    // The default crop cut the ear tips at the top edge: this one keeps both ears and the face whole,
    // with the tail flame at the right edge as in the legacy portrait.
    portrait: { crop: { x: 14, y: 7, size: 36 } },
}

