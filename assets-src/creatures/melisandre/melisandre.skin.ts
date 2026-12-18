/**
 * Melisandre skin for the humanoid rig (GRI-74), after the red priestess of Game of Thrones: a tall,
 * slender woman with long straight auburn hair parted in the middle, porcelain skin, a stern face
 * (brows slanting down to the center, almond eyes, a small straight mouth), a crimson gown with a
 * narrow deep neckline, fitted sleeves opening in bells at the wrists and a long flowing skirt, a ruby
 * choker at the throat and a wine-dark cloak hanging behind her. Art lives in ./parts/*.svg.
 *
 * Clips are the generic humanoid ones (SVG timing). Her poses layer her fire on the generic poses: the
 * first attack gathers a fireball and throws it (the fire-ball and fire-flame of the legacy row); the
 * second opens her arms wide while the ruby flares and flames leave her palms (ruby-flare and the large
 * fire-flame); the channel grows a fireball over her head while the halo of flames turns. The palm
 * flames and the halo flames flicker in three phases, frame by frame (`withFlamePhases`).
 */
import { flamePhaseIndex } from "../rig/flamePhases.ts"
import { proportionedHumanoidRig } from "../rig/humanoid.ts"
import { CAST_FRAMES, castPose, frontArms, HUMANOID_CLIPS, HUMANOID_POSES, idlePose, layerPoses, plantFeet, sideArms, WALK_FRAMES, walkPose, type WalkStyle } from "../rig/poses.ts"
import type { BonePoseMap, ClipDef, ClipFrame, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"

/**
 * A slender adult build: narrower shoulders and hips, a longer neck (the head 1.5 px higher) and
 * longer arms. Ground contact, pelvis and torso stay those of the humanoid rig, so the feet pivot is
 * still `HUMANOID_FEET` (shadow center of `melisandre.svg`).
 */
export const MELISANDRE_PROPORTIONS = { shoulder: -1.5, hip: -1, headDrop: -1.5, arm: 1 } as const
export const MELISANDRE_RIG = proportionedHumanoidRig("humanoid-melisandre", MELISANDRE_PROPORTIONS)

const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** The three flicker phases of her flames, in the order the frames play them. */
export const FLAME_PHASES = ["a", "b", "c"] as const
export type FlamePhase = (typeof FLAME_PHASES)[number]
/** Effect of each phase part: palm flames (`palmA`...) and halo flames (`haloA`...). */
export const palmPhaseEffect = (phase: FlamePhase) => `palm${phase.toUpperCase()}`
export const haloPhaseEffect = (phase: FlamePhase) => `halo${phase.toUpperCase()}`

/** Parts every view shares: shadows, halo, fire effects, limbs, cloak, gown and head. */
function commonParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    const palm = (side: "l" | "r", bone: string): PartDef[] =>
        FLAME_PHASES.map((phase) => ({ id: `${p}-fire-${side}-${phase}`, bone, view, layer: "fx", effect: palmPhaseEffect(phase) }))
    return [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        { id: `${p}-fire-ring`, bone: "shadow", view, layer: "shadow", effect: "fire" },
        { id: `${p}-aura-back`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        ...FLAME_PHASES.map((phase): PartDef => ({ id: `${p}-halo-${phase}`, bone: "fxAura", view, layer: "fx", effect: haloPhaseEffect(phase) })),
        { id: `${p}-aura-front`, bone: "fxAura", view, layer: "fx", effect: "aura" },
        { id: `${p}-orb`, bone: "fxHand", view, layer: "fx", effect: "orb" },
        { id: `${p}-trail`, bone: "fxHand", view, layer: "fx", effect: "trail" },
        { id: `${p}-flame`, bone: "fxHand", view, layer: "fx", effect: "flame" },
        { id: `${p}-core`, bone: "fxHand", view, layer: "fx", effect: "core" },
        { id: `${p}-ruby`, bone: "torso", view, layer: "fx", effect: "ruby" },
        { id: `${p}-cloak`, bone: "torso", view, layer: "body" },
        { id: `${p}-boot-l`, bone: "footL", view, layer: "body" },
        { id: `${p}-boot-r`, bone: "footR", view, layer: "body" },
        { id: `${p}-skirt`, bone: "pelvis", view, layer: "body" },
        { id: `${p}-torso`, bone: "torso", view, layer: "body" },
        { id: `${p}-upperarm-l`, bone: "upperArmL", view, layer: "body" },
        { id: `${p}-forearm-l`, bone: "lowerArmL", view, layer: "body" },
        { id: `${p}-hand-l`, bone: "handL", view, layer: "body" },
        { id: `${p}-glow-l`, bone: "handL", view, layer: "fx", effect: "glow" },
        ...palm("l", "handL"),
        { id: `${p}-upperarm-r`, bone: "upperArmR", view, layer: "body" },
        { id: `${p}-forearm-r`, bone: "lowerArmR", view, layer: "body" },
        { id: `${p}-hand-r`, bone: "handR", view, layer: "body" },
        { id: `${p}-glow-r`, bone: "handR", view, layer: "fx", effect: "glow" },
        ...palm("r", "handR"),
        { id: `${p}-head`, bone: "head", view, layer: "body" },
        { id: `${p}-hair`, bone: "head", view, layer: "body" },
    ]
}

const parts: PartDef[] = [...commonParts("front"), ...commonParts("back"), ...commonParts("side")]

export const MELISANDRE_SKIN_PARTS = parts

const phased = (p: string, name: string) => FLAME_PHASES.map((phase) => `${p}-${name}-${phase}`)
const armL = (p: string) => [`${p}-upperarm-l`, `${p}-forearm-l`, `${p}-hand-l`, `${p}-glow-l`, ...phased(p, "fire-l")]
const armR = (p: string) => [`${p}-upperarm-r`, `${p}-forearm-r`, `${p}-hand-r`, `${p}-glow-r`, ...phased(p, "fire-r")]
const halo = (p: string) => [`${p}-aura-back`, ...phased(p, "halo")]

/** A tall woman's glide under a long gown: short stride, little bounce, a sway of the hips. */
export const MELISANDRE_WALK_STYLE: WalkStyle = {
    stride: 18,
    knee: 20,
    bob: 0.6,
    lean: -1.5,
    armSwing: 9,
    frontArmSwing: 3.5,
    pelvisSway: 2.5,
    lift: 1.1,
    glow: 0,
}

/** The fireball (`fxHand`) over the head while she channels, per view (offsets from its rest joint). */
const OVERHEAD: Readonly<Record<RigView, { x: number; y: number }>> = {
    front: { x: 0, y: -33 },
    back: { x: 0, y: -6 },
    side: { x: 11, y: -24 },
}

function overhead(scale: number, rot = 0): Pose {
    const focus = (view: RigView): BonePoseMap => ({ fxHand: { ...OVERHEAD[view], rot, sx: scale, sy: scale } })
    return { views: { front: focus("front"), back: focus("back"), side: focus("side") } }
}

/** Arms opened wide (the cast arms of `melisandre.svg`), reaching toward the target in profile. */
function openArms(upper: number, lower: number, near: number, far: number, torso: BonePoseMap["torso"] = {}): Pose {
    return {
        views: {
            front: { ...frontArms(upper, lower), torso },
            back: { ...frontArms(upper, lower), torso },
            side: { ...sideArms(near, far, 8, 6), torso: { ...torso, rot: (torso?.rot ?? 0) - 4 } },
        },
    }
}

const fire = (intensity: number): Pose => ({ effects: { fire: intensity } })

const poses: Record<string, Pose> = { ...HUMANOID_POSES }

// No fire on her hands at rest, as in the legacy idle and walking rows.
poses.idle_0 = idlePose(0, 0)
poses.idle_1 = idlePose(1, 0)
for (let index = 0; index < WALK_FRAMES; index++) poses[`walk_${index}`] = plantFeet(walkPose(index, WALK_FRAMES, MELISANDRE_WALK_STYLE))

// First attack: the generic bolt thrust, gathering a fireball over the casting shadow of the legacy row.
// On the impact tick the fireball streaks toward the target; the next tick holds the throw without the
// streak, then the faint flame of the legacy row lingers while she recovers.
for (const name of ["atk1_ready", "atk1_windup", "atk1_charge", "atk1_strike", "atk1_follow", "atk1_recover"]) {
    poses[name] = layerPoses(HUMANOID_POSES[name], fire(name === "atk1_ready" || name === "atk1_recover" ? 0.5 : 1), {
        effects: { trail: name === "atk1_strike" ? 1 : 0, flame: name === "atk1_follow" ? 0.7 : name === "atk1_recover" ? 0.35 : 0 },
    })
}
poses.atk1_strike_after = layerPoses(HUMANOID_POSES.atk1_strike, fire(1), { effects: { trail: 0, orb: 0.7, flame: 0.5 } })

// Second attack: the ruby at her throat flares while her arms open wide, and flames leave her palms
// (`burst`: the palm flames, split into phases by `withFlamePhases`).
poses.atk2_ready = layerPoses(openArms(20, -4, 10, 6), { effects: { glow: 0.45, ruby: 0.35, fire: 0.5 } })
poses.atk2_gather = layerPoses(openArms(64, 8, 34, 26, { y: -0.5 }), { effects: { glow: 0.8, ruby: 0.75, fire: 1 } })
poses.atk2_prep = layerPoses(openArms(96, 14, 58, 48, { y: -1 }), { effects: { glow: 1, ruby: 1, burst: 0.45, fire: 1 } })
poses.atk2_release = layerPoses(openArms(104, 18, 84, 74, { y: -1.5 }), { effects: { glow: 1, ruby: 1, burst: 1, fire: 1 } })
poses.atk2_recover = layerPoses(openArms(40, -4, 26, 16), { effects: { glow: 0.5, ruby: 0.4, burst: 0.3, fire: 0.5 } })

// Channel: a fireball grows over her raised hands and burns down, as the legacy casting row grows and
// fades its fireball, while the halo of flames turns (`aura`: the halo, its flames split into phases).
for (let index = 0; index < CAST_FRAMES; index++) {
    const growth = index / (CAST_FRAMES - 1)
    poses[`cast_${index}`] = layerPoses(castPose(index, CAST_FRAMES), overhead(0.7 + 0.4 * growth, 30 * index), {
        effects: { core: 1 - 0.4 * growth, ruby: 0.5, fire: 1 },
    })
}

/** The first attack's two-tick throw split into the impact tick with the streak and a tick without it. */
const BASE_CLIPS: readonly ClipDef[] = HUMANOID_CLIPS.map((clip) =>
    clip.action !== "attacking1"
        ? clip
        : {
              ...clip,
              frames: clip.frames.flatMap((frame) =>
                  frame.pose === "atk1_strike" ? [{ pose: "atk1_strike", impact: true }, ...((frame.hold ?? 1) > 1 ? [{ pose: "atk1_strike_after", hold: (frame.hold ?? 1) - 1 }] : [])] : [frame]
              ),
          }
)

/**
 * Splits her flames into flicker phases. Every tick of a clip whose pose lights the palm flames
 * (`burst`) or the halo (`aura`) plays a variant of that pose, `<pose>@a`, `@b` or `@c`, with only that
 * phase's palm and halo parts lit (at the pose's intensity). The phase follows the tick index through
 * the rig's shared `flamePhaseIndex` (the one of Fandral), so consecutive ticks never share a phase, the
 * loop's wrap included, and the flicker is deterministic and never draws a random number. Holds are split into single ticks where the
 * phase changes; every clip keeps its tick count and the impact stays on the same tick.
 */
export function withFlamePhases(clips: readonly ClipDef[], library: PoseLibrary): { clips: ClipDef[]; poses: Record<string, Pose> } {
    const result: Record<string, Pose> = { ...library }
    const phasedClips = clips.map((clip) => {
        const ticks = clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, (_, index) => ({ pose: frame.pose, impact: Boolean(frame.impact) && index === 0 })))
        const named = ticks.map((tick, index) => {
            const base = library[tick.pose]
            const palm = base?.effects?.burst ?? 0
            const ring = base?.effects?.aura ?? 0
            if (!base || (palm <= 0 && ring <= 0)) return tick
            const phase = FLAME_PHASES[flamePhaseIndex(index, ticks.length)]
            const name = `${tick.pose}@${phase}`
            if (!result[name]) {
                const effects: Record<string, number> = {}
                for (const other of FLAME_PHASES) {
                    effects[palmPhaseEffect(other)] = other === phase ? palm : 0
                    effects[haloPhaseEffect(other)] = other === phase ? ring : 0
                }
                result[name] = layerPoses(base, { effects })
            }
            return { pose: name, impact: tick.impact }
        })
        const frames: ClipFrame[] = []
        for (const tick of named) {
            const last = frames.at(-1)
            if (last && last.pose === tick.pose && !tick.impact) last.hold = (last.hold ?? 1) + 1
            else frames.push(tick.impact ? { pose: tick.pose, impact: true } : { pose: tick.pose })
        }
        return { ...clip, frames }
    })
    return { clips: phasedClips, poses: result }
}

const phasedFlames = withFlamePhases(BASE_CLIPS, poses)

export const MELISANDRE_POSES: PoseLibrary = phasedFlames.poses

export const MELISANDRE_CLIPS: readonly ClipDef[] = phasedFlames.clips

export const MELISANDRE_SKIN: SkinDef = {
    name: "melisandre",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        front: ["f-shadow", "f-fire-ring", ...halo("f"), "f-cloak", "f-boot-l", "f-boot-r", "f-skirt", "f-torso", "f-ruby", ...armL("f"), ...armR("f"), "f-head", "f-hair", "f-trail", "f-orb", "f-flame", "f-core", "f-aura-front"],
        // Facing away: the cloak hangs over her back and the hair falls over it; the ruby flares at her
        // throat, behind her; the fire she throws is drawn over her hair, as the legacy up row draws its
        // fireball over the figure.
        back: ["b-shadow", "b-fire-ring", ...halo("b"), "b-boot-l", "b-boot-r", "b-skirt", "b-torso", "b-ruby", "b-cloak", ...armL("b"), ...armR("b"), "b-head", "b-hair", "b-trail", "b-orb", "b-flame", "b-core", "b-aura-front"],
        // Far arm and far shoe behind the gown, hair down her back, near arm over everything.
        side: ["s-shadow", "s-fire-ring", ...halo("s"), "s-cloak", ...armR("s"), "s-boot-r", "s-boot-l", "s-skirt", "s-torso", "s-ruby", "s-head", "s-hair", ...armL("s"), "s-trail", "s-orb", "s-flame", "s-core", "s-aura-front"],
    },
    outline: { color: "#14030a", alphaThreshold: 150 },
    palette: {
        outline: "#14030a",
        cloakLight: "#5c121a",
        cloak: "#3a0a10",
        cloakDark: "#1e0407",
        gownLight: "#d22a33",
        gown: "#9e121c",
        gownDark: "#4e070d",
        hairLight: "#b8432a",
        hair: "#7a1c12",
        hairDark: "#3d0b07",
        skin: "#f0dccf",
        skinShade: "#c9a08e",
        eyes: "#2a0b0a",
        brows: "#4a1009",
        lips: "#7a1018",
        ruby: "#d40a1a",
        gold: "#b8862f",
        shoes: "#1a0a0c",
        fire: "#ff5a14",
        fireCore: "#fff6c8",
    },
    clips: MELISANDRE_CLIPS,
    // Head, hair, choker and neckline; clear of the cloak in the corners.
    portrait: { crop: { x: 19, y: 10, size: 26 } },
}
