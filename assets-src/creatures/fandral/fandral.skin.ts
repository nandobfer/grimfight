/**
 * Fandral skin, rig and clips (GRI-69): the fire cat of the Druid of the Flame, on the shared
 * quadruped rig of Helyna's forms (GRI-56). The art in ./parts/*.svg follows the jaguar's anatomy
 * (`druid_cat`) with a body of fire: a pale core along the back, orange body, deep red belly and
 * paws, ember stripes, a crest of flames along the spine, a mane of flames, flame ears, white-hot
 * eyes, glowing claws and a long tail ending in a flame. Its own effects (fire claws, fire bite and
 * the ring of fire of his casting) are in ./parts/fx.svg.
 *
 * The identity is new on purpose: `fandral.svg` (the black cat) stays in public/ for the
 * side-by-side preview and the reversal.
 *
 * Poses come from the shared quadruped library (`quadrupedActionPoses`, its planted paws included).
 * The clips are Fandral's own, so every action keeps the timing of `fandral.svg`
 * (`SvgSpritesheetLayout`, `svgSpritesheetFrameRate`):
 *
 * | Clip       | Legacy frames | Atlas frames | Impact (legacy / atlas) | Content                                         |
 * | ---------- | ------------- | ------------ | ----------------------- | ----------------------------------------------- |
 * | idle       | 2             | 2            | -                       | breath, the tail swaying                        |
 * | walking    | 9             | 9            | -                       | trot in diagonal pairs                          |
 * | attacking1 | 8             | 8            | 5 / 5                   | rear up (2 ticks), wind up, fire claws, follow  |
 * | attacking2 | 6             | 6            | 4 / 4                   | crouch (2 ticks), pounce, fire bite, follow     |
 * | casting    | 7             | 7            | -                       | raised roar with the ring of fire               |
 */
import type { ClipDef, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { QUADRUPED_CAST_FRAMES, QUADRUPED_WALK_FRAMES, quadrupedActionPoses } from "../rig/quadrupedPoses.ts"
import { proportionedQuadrupedRig } from "../rig/quadruped.ts"
import { quadrupedSkin } from "../rig/quadrupedSkin.ts"
import { SVG_SPRITESHEET_ANIMATIONS, svgSpritesheetFrameRate, type SvgSpritesheetAnimationKey } from "../../../src/game/creature/visual/SvgSpritesheetLayout.ts"

/** Size of the drawing in its 64px frame, from the feet up (in-game scale and hitbox unchanged), as the jaguar's. */
export const FANDRAL_SCALE = 1.2

/** A lean big cat: a little longer and taller than the jaguar, as narrow. */
export const FANDRAL_PROPORTIONS = { length: 2, height: 1, width: -0.5 } as const

export const FANDRAL_RIG = proportionedQuadrupedRig("quadruped-fandral", FANDRAL_PROPORTIONS)

export const FANDRAL_POSES = quadrupedActionPoses({
    // The jaguar's walk, with a longer stride and a looser tail.
    walk: { stride: 30, knee: 38, bob: 0.7, nod: 2, tail: 15, lift: 2.4, roll: 1.2 },
    rear: 1.5,
    reach: 3,
    leap: 5,
    // Raised roar: the ring of fire grows around him.
    roar: 2,
    scale: FANDRAL_SCALE,
    fxInset: 4,
})

/** Rate of a legacy row (`svgSpritesheetFrameRate` of its frame count), so every loop lasts the same as in `fandral.svg`. */
function legacyRate(action: SvgSpritesheetAnimationKey): number {
    const row = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)
    if (!row) throw new Error(`No legacy row for "${action}"`)
    return svgSpritesheetFrameRate(row.usedFramesPerRow)
}

export const FANDRAL_CLIPS: readonly ClipDef[] = [
    { action: "idle", frameRate: legacyRate("idle"), frames: [{ pose: "idle_0" }, { pose: "idle_1" }] },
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

/** Dark ember outline (as the jaguar's dark brown), never black. */
export const FANDRAL_OUTLINE = "#3a1206"

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/**
 * Parts present in every frame of every clip, per view (the kit): the crest of flames (chest and rump),
 * the mane (collar), the flame ears and eyes (head), the glowing claws (paws) and the tail flame
 * (`tail-tip`; in the front view, where the rig draws no tail, it licks up inside `f-rump`).
 */
export function fandralKitParts(view: RigView): string[] {
    const p = VIEW_PREFIX[view]
    const paws = ["front-paw-l", "front-paw-r", "hind-paw-l", "hind-paw-r"].map((paw) => `${p}-${paw}`)
    const tail = view === "front" ? [] : [`${p}-tail-tip`]
    return [`${p}-chest`, `${p}-rump`, `${p}-collar`, `${p}-head`, ...paws, ...tail]
}

const base = quadrupedSkin("fandral", FANDRAL_OUTLINE, true, { fxSource: "parts/fx.svg" })

export const FANDRAL_SKIN: SkinDef = {
    ...base,
    palette: {
        ...base.palette,
        core: "#fff8d2",
        fire: "#ff9a2a",
        ember: "#e2531a",
        belly: "#a8290f",
        stripe: "#5c1608",
        eye: "#fffbe2",
    },
    clips: FANDRAL_CLIPS,
    // The quadruped rig has no pelvis bone for the default crop: the face, the flame ears and the mane.
    portrait: { crop: { x: 18, y: 16, size: 28 } },
}
