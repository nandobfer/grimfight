/**
 * Fandral skin, rig and clips (GRI-69): the black cat of fandral.svg, as the Druid of the Flame, on
 * the shared quadruped rig of Helyna's forms (GRI-56). The art in ./parts/*.svg follows the jaguar's
 * anatomy (`druid_cat`) with the fur of the legacy sheet: blue-black with a sheen along the back and
 * the head, a darker belly and legs, the ember rune on the flank, fire eyes and glowing claws. The
 * flames (crest along the spine, mane, ears, tail tip and the four paws) are parts of their own in
 * ./parts/flames.svg, in three phases each, and flicker in every frame (`withFlamePhases`). His
 * effects (fire claws, fire bite and the ring of fire of his casting) are in ./parts/fx.svg.
 *
 * `fandral.svg` stays in public/ for the side-by-side preview and the reversal.
 *
 * Poses come from the shared quadruped library (`quadrupedActionPoses`, its planted paws included).
 * The clips are Fandral's own, so every action keeps the timing of `fandral.svg`
 * (`SvgSpritesheetLayout`, `svgSpritesheetFrameRate`):
 *
 * | Clip       | Legacy frames | Atlas frames | Impact (legacy / atlas) | Content                                         |
 * | ---------- | ------------- | ------------ | ----------------------- | ----------------------------------------------- |
 * | idle       | 2             | 6 (same loop)| -                       | breath up and down, the flames flickering       |
 * | walking    | 9             | 9            | -                       | trot in diagonal pairs                          |
 * | attacking1 | 8             | 8            | 5 / 5                   | rear up (2 ticks), wind up, fire claws, follow  |
 * | attacking2 | 6             | 6            | 4 / 4                   | crouch (2 ticks), pounce, fire bite, follow     |
 * | casting    | 7             | 7            | -                       | raised roar with the ring of fire               |
 *
 * The idle loop lasts as long as the legacy one (2 frames at its row rate), in 6 frames, so the
 * flames change three times per breath instead of only twice.
 */
import type { ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { QUADRUPED_CAST_FRAMES, QUADRUPED_WALK_FRAMES, plantPaws, quadrupedActionPoses, quadrupedBreathPose, quadrupedPulse } from "../rig/quadrupedPoses.ts"
import { proportionedQuadrupedRig } from "../rig/quadruped.ts"
import { quadrupedSkin } from "../rig/quadrupedSkin.ts"
import { layerPoses } from "../rig/poses.ts"
import { SVG_SPRITESHEET_ANIMATIONS, svgSpritesheetCycleSeconds, svgSpritesheetFrameRate, type SvgSpritesheetAnimationKey } from "../../../src/game/creature/visual/SvgSpritesheetLayout.ts"

/** Size of the drawing in its 64px frame, from the feet up (in-game scale and hitbox unchanged), as the jaguar's. */
export const FANDRAL_SCALE = 1.2

/** A lean big cat: a little longer and taller than the jaguar, as narrow. */
export const FANDRAL_PROPORTIONS = { length: 2, height: 1, width: -0.5 } as const

export const FANDRAL_RIG = proportionedQuadrupedRig("quadruped-fandral", FANDRAL_PROPORTIONS)

/** Side view: claw and bite effects moved back toward the body (frame pixels). */
const FANDRAL_FX_INSET = 4

/** What the shared library lays over each of its poses (scale from the feet, effects inset), for the poses Fandral adds. */
const FANDRAL_FIGURE: Pose = { bones: { root: { sx: FANDRAL_SCALE, sy: FANDRAL_SCALE } }, views: { side: { fxHand: { x: FANDRAL_FX_INSET } } } }

const ACTION_POSES = quadrupedActionPoses({
    // The jaguar's walk, with a longer stride and a looser tail.
    walk: { stride: 30, knee: 38, bob: 0.7, nod: 2, tail: 15, lift: 2.4, roll: 1.2 },
    rear: 1.5,
    reach: 3,
    leap: 5,
    // Raised roar: the ring of fire grows around him.
    roar: 2,
    scale: FANDRAL_SCALE,
    fxInset: FANDRAL_FX_INSET,
})

/** Breath poses of the idle loop: up then down, as the shared `idle_0` (empty lungs) and `idle_1` (full). */
export const FANDRAL_BREATH_FRAMES = 6

function breathPose(index: number): Pose {
    const breath = quadrupedPulse(index, FANDRAL_BREATH_FRAMES)
    return layerPoses(plantPaws(quadrupedBreathPose(breath, 4 * breath)), FANDRAL_FIGURE)
}

/** Pose library before the flames: the shared actions plus the breath of the idle loop. */
const BASE_POSES: PoseLibrary = {
    ...ACTION_POSES,
    ...Object.fromEntries(Array.from({ length: FANDRAL_BREATH_FRAMES }, (_, index) => [`breath_${index}`, breathPose(index)])),
}

/** Rate of a legacy row (`svgSpritesheetFrameRate` of its frame count), so every loop lasts the same as in `fandral.svg`. */
function legacyRate(action: SvgSpritesheetAnimationKey): number {
    const row = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)
    if (!row) throw new Error(`No legacy row for "${action}"`)
    return svgSpritesheetFrameRate(row.usedFramesPerRow)
}

/** Clips before the flames: one pose per frame, held for some ticks. */
const BASE_CLIPS: readonly ClipDef[] = [
    // The legacy idle loop (2 frames at its row rate) in 6 frames: same length, three times the frames.
    { action: "idle", frameRate: FANDRAL_BREATH_FRAMES / svgSpritesheetCycleSeconds("idle"), frames: Array.from({ length: FANDRAL_BREATH_FRAMES }, (_, index) => ({ pose: `breath_${index}` })) },
    { action: "walking", frameRate: legacyRate("walking"), frames: Array.from({ length: QUADRUPED_WALK_FRAMES }, (_, index) => ({ pose: `walk_${index}` })) },
    {
        action: "attacking1",
        frameRate: legacyRate("attacking1"),
        frames: [
            { pose: "idle_0" },
            { pose: "swipe_ready", hold: 2 },
            { pose: "swipe_windup" },
            { pose: "swipe_hit", impact: true },
            { pose: "swipe_follow", hold: 2 },
            { pose: "idle_0" },
        ],
    },
    {
        action: "attacking2",
        frameRate: legacyRate("attacking2"),
        frames: [{ pose: "bite_ready", hold: 2 }, { pose: "bite_launch" }, { pose: "bite_hit", impact: true }, { pose: "bite_follow" }, { pose: "idle_0" }],
    },
    { action: "casting", frameRate: legacyRate("casting"), frames: Array.from({ length: QUADRUPED_CAST_FRAMES }, (_, index) => ({ pose: `cast_${index}` })) },
]

/** The three phases of every flame, each lit by its pose effect. */
export const FLAME_PHASES = [
    { suffix: "a", effect: "flameA" },
    { suffix: "b", effect: "flameB" },
    { suffix: "c", effect: "flameC" },
] as const

/** Phase of frame `index` in a clip of `count` frames: a different one from the frame before, the loop's wrap included. */
export function flamePhaseIndex(index: number, count: number): number {
    // 0, 1, 2, 0, 1, 2...; a loop of 3n + 1 frames ends on 1 instead of 0, which differs from both neighbours.
    if (count > 1 && count % 3 === 1 && index === count - 1) return 1
    return index % 3
}

/**
 * Lights one flame phase per frame (GRI-69, plan v3): every frame of every clip plays its own
 * variant `<pose>@<phase>` of its pose (the pose plus that phase's effect), consecutive frames never
 * share a phase, and a held pose becomes as many frames of the same pose with the phase changing.
 * Same ticks, same impact frame: only the flames move.
 */
export function withFlamePhases(clips: readonly ClipDef[], poses: PoseLibrary): { clips: ClipDef[]; poses: PoseLibrary } {
    const library: Record<string, Pose> = {}
    const phased = clips.map((clip) => {
        const ticks = clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, (_, tick) => ({ pose: frame.pose, impact: tick === 0 && frame.impact })))
        return {
            ...clip,
            frames: ticks.map(({ pose, impact }, index) => {
                const phase = FLAME_PHASES[flamePhaseIndex(index, ticks.length)]
                const name = `${pose}@${phase.suffix}`
                library[name] ??= layerPoses(poses[pose], { effects: { [phase.effect]: 1 } })
                return impact ? { pose: name, impact: true } : { pose: name }
            }),
        }
    })
    return { clips: phased, poses: library }
}

const PHASED = withFlamePhases(BASE_CLIPS, BASE_POSES)

export const FANDRAL_CLIPS: readonly ClipDef[] = PHASED.clips
export const FANDRAL_POSES: PoseLibrary = PHASED.poses

/** Outline of the black cat of fandral.svg. */
export const FANDRAL_OUTLINE = "#05060a"

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }
const PAWS = ["front-paw-l", "front-paw-r", "hind-paw-l", "hind-paw-r"] as const

/**
 * Flames of each view, as the body part they burn on: the crest along the spine (chest, rump), the
 * mane (collar), the ears (head), the tail flame (tail-tip; in the front view, where the rig draws no
 * tail, it licks up behind the back, on the rump) and the four paws.
 */
const FLAME_PLACES: Readonly<Record<RigView, readonly string[]>> = {
    front: ["rump", "collar", "head", ...PAWS],
    back: ["head", "collar", "rump", "tail-tip", ...PAWS],
    side: ["tail-tip", "rump", "chest", "collar", "head", ...PAWS],
}

/** Flame part of `place` in `view` for one phase: `<view>-flame-<place>-<phase>`. */
export function fandralFlamePart(view: RigView, place: string, suffix: string): string {
    return `${VIEW_PREFIX[view]}-flame-${place}-${suffix}`
}

/** Flame places of a view (each drawn in one of its three phases in every frame). */
export function fandralFlamePlaces(view: RigView): readonly string[] {
    return FLAME_PLACES[view]
}

/** Fur parts present in every frame of every clip, per view: body, head with its fire eyes, paws with their glowing claws. */
export function fandralKitParts(view: RigView): string[] {
    const p = VIEW_PREFIX[view]
    const tail = view === "front" ? [] : [`${p}-tail-tip`]
    return [`${p}-chest`, `${p}-rump`, `${p}-collar`, `${p}-head`, ...PAWS.map((paw) => `${p}-${paw}`), ...tail]
}

const base = quadrupedSkin("fandral", FANDRAL_OUTLINE, true, { fxSource: "parts/fx.svg" })

/** Flame parts (no outline, as the fire of fandral.svg) on the bone of the part they burn on, drawn right after it. */
function flameSkin(skin: SkinDef): Pick<SkinDef, "parts" | "drawOrder"> {
    const parts: PartDef[] = [...skin.parts]
    const drawOrder = {} as Record<RigView, readonly string[]>
    for (const view of ["front", "back", "side"] as const) {
        const order = [...skin.drawOrder[view]]
        for (const place of FLAME_PLACES[view]) {
            const bodyId = `${VIEW_PREFIX[view]}-${place}`
            const body = skin.parts.find((part) => part.id === bodyId && part.view === view)
            if (!body) throw new Error(`Fandral: no ${bodyId} part to burn on`)
            const ids = FLAME_PHASES.map(({ suffix, effect }) => {
                const id = fandralFlamePart(view, place, suffix)
                parts.push({ id, bone: body.bone, view, layer: "fx", effect })
                return id
            })
            order.splice(order.indexOf(bodyId) + 1, 0, ...ids)
        }
        drawOrder[view] = order
    }
    return { parts, drawOrder }
}

export const FANDRAL_SKIN: SkinDef = {
    ...base,
    sources: [...base.sources, "parts/flames.svg"],
    ...flameSkin(base),
    palette: {
        ...base.palette,
        fur: "#303449",
        furShade: "#121622",
        furDark: "#06070d",
        sheen: "#566079",
        fire: "#f97316",
        fireTip: "#fff4a3",
        fireBase: "#b91c1c",
    },
    clips: FANDRAL_CLIPS,
    // The quadruped rig has no pelvis bone for the default crop: the face, the flame ears and the mane.
    portrait: { crop: { x: 18, y: 16, size: 28 } },
}
