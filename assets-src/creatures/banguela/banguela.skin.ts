/**
 * Banguela skin, rig and clips (GRI-59): a small dragon that is always flying and spits fireballs. Keeps
 * the colors of banguela.png: blue-black scales with teal markings, black membrane wings and amber eyes.
 *
 * Rig: `DRAGON_RIG`. The shadow stays on the feet pivot every creature shares, and the whole body hovers
 * above it (`BANGUELA_HOVER`, checked on every frame by the exporter): idle is hovering, walking is flying
 * forward, and both attacks and the channel happen in the air. Each wing beat lifts the body a little and
 * shrinks its shadow.
 *
 * Both attacks are a fireball spat from the mouth (a quick spit and a heavier one after a wing beat), and
 * both land at the moment his legacy attack lands (`LPC_SPELLCASTER_TIMING_REFERENCE`: the spellcast row
 * of the LPC sheet); the channel keeps the loop of its shooting row.
 */
import type { FlyingLocomotion } from "../../../scripts/creature-rig/airborne.ts"
import type { BonePoseMap, ClipDef, PartDef, Pose, PoseLibrary, RigView, SkinDef } from "../../../scripts/creature-rig/types.ts"
import { DRAGON_RIG } from "../rig/dragon.ts"
import { layerPoses, loopPulse } from "../rig/poses.ts"

export const BANGUELA_RIG = DRAGON_RIG

/** Always in the air: his lowest body pixel stays this many pixels above the feet line. */
export const BANGUELA_HOVER: FlyingLocomotion = { kind: "flying", minClearance: 5 }

const TAU = Math.PI * 2
const VIEW_PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

function viewParts(view: RigView): PartDef[] {
    const p = VIEW_PREFIX[view]
    const body = (id: string, bone: string): PartDef => ({ id: `${p}-${id}`, bone, view, layer: "body" })
    const fx = (id: string, bone: string, effect: string): PartDef => ({ id: `${p}-${id}`, bone, view, layer: "fx", effect })
    const parts: PartDef[] = [
        { id: `${p}-shadow`, bone: "shadow", view, layer: "shadow" },
        fx("embers", "fxAura", "aura"),
        fx("glow", "fxMouth", "glow"),
        fx("fireball", "fxMouth", "orb"),
        fx("burst", "fxMouth", "burst"),
        body("wing-l", "wingL"),
        body("wingtip-l", "wingTipL"),
        body("wing-r", "wingR"),
        body("wingtip-r", "wingTipR"),
        body("tail-1", "tail1"),
        body("tail-2", "tail2"),
        body("tail-3", "tail3"),
        body("leg-l", "legL"),
        body("foot-l", "footL"),
        body("leg-r", "legR"),
        body("foot-r", "footR"),
        body("body", "body"),
        body("neck", "neck"),
        body("head", "head"),
    ]
    // Seen from behind, the forelegs and the jaw are hidden by the body and the head.
    if (view !== "back") parts.push(body("jaw", "jaw"), body("arm-l", "armL"), body("claw-l", "clawL"), body("arm-r", "armR"), body("claw-r", "clawR"))
    return parts
}

const parts: PartDef[] = [...viewParts("front"), ...viewParts("back"), ...viewParts("side")]

// --- Poses -------------------------------------------------------------------------------------
//
// Screen space, y down, positive rotation clockwise. In `front`/`back` the `L` wing rises with a positive
// angle (the `R` wing mirrors it); in `side` (facing left) a negative angle raises the wings and a negative
// body rotation tips the nose down. The jaw opens with a positive offset in `front` and a negative angle in
// `side`.

interface Beat {
    /** Wing angle at the top and bottom of the beat (degrees around the shoulder). */
    wing: number
    /** Extra bend of the wing tips, a little behind the wing. */
    tip: number
    /** Pixels the body sinks on the upstroke and rises on the downstroke. */
    bob: number
}

/** One moment (`phase` in [0, 1), 0 = wings up) of a wing beat: wings, body height, shadow, tail and legs. */
function beat(phase: number, { wing, tip, bob }: Beat): Pose {
    const up = Math.cos(TAU * phase)
    const tipUp = Math.cos(TAU * phase - 0.9)
    const sway = Math.sin(TAU * phase)
    const frontBack: BonePoseMap = {
        wingL: { rot: wing * up },
        wingTipL: { rot: tip * tipUp },
        wingR: { rot: -wing * up },
        wingTipR: { rot: -tip * tipUp },
        tail1: { rot: 3 * sway },
        tail2: { rot: 5 * sway },
    }
    return {
        // Higher body, smaller shadow.
        bones: { hover: { y: bob * up }, shadow: { sx: 1 + 0.06 * up, sy: 1 + 0.06 * up } },
        views: {
            front: frontBack,
            back: frontBack,
            side: {
                wingL: { rot: -wing * up },
                wingTipL: { rot: -tip * tipUp },
                wingR: { rot: -0.9 * wing * up },
                wingTipR: { rot: -tip * tipUp },
                tail1: { rot: 4 * sway },
                tail2: { rot: 6 * sway },
                tail3: { rot: 8 * sway },
                legL: { rot: 4 * sway },
                legR: { rot: 4 * sway },
            },
        },
    }
}

const HOVER: Beat = { wing: 24, tip: 12, bob: 1 }
const FLIGHT: Beat = { wing: 32, tip: 16, bob: 1.2 }
const POWER: Beat = { wing: 36, tip: 18, bob: 1.4 }

function idle(phase: number): Pose {
    return beat(phase, HOVER)
}

/** Flying forward: stronger beats, nose down in profile, legs and tail streaming behind. */
const forward: Pose = {
    views: {
        front: { head: { y: 0.4 }, legL: { rot: 6 }, legR: { rot: -6 } },
        back: { head: { y: -0.4 } },
        side: { body: { rot: -9 }, head: { rot: 7 }, legL: { rot: -24 }, legR: { rot: -20 }, tail1: { rot: 4 } },
    },
}

/** Walk frames: the LPC walk loop is flown instead. */
const FLIGHT_FRAMES = 9

function flight(index: number): Pose {
    return layerPoses(beat(index / FLIGHT_FRAMES, FLIGHT), forward)
}

/** Head and fire of a spit; `fire` is how far the fireball has left the mouth (pixels). */
function spit(options: { head: number; neck: number; lift: number; jaw: number; fire: number; size: number }): Pose {
    const { head, neck, lift, jaw, fire, size } = options
    return {
        views: {
            // Toward the camera the fireball only drops a little below the chin, so it reads as leaving the mouth.
            front: { head: { y: lift }, jaw: { y: jaw / 12 }, fxMouth: { y: 0.5 * fire, sx: size, sy: size } },
            back: { head: { y: lift }, fxMouth: { y: -fire, sx: size, sy: size } },
            // The muzzle already reaches toward the frame edge in profile: the fire travels less there.
            side: { neck: { x: neck }, head: { rot: head }, jaw: { rot: -jaw }, fxMouth: { x: -0.6 * fire, sx: size, sy: size } },
        },
    }
}

/** Channel loop poses: wings held wide, fire glowing in the mouth, embers circling him. */
const CHANNEL_POSES = 5

function channel(index: number): Pose {
    const pulse = loopPulse(index, CHANNEL_POSES)
    return layerPoses(
        beat(0.12 + 0.12 * pulse, { wing: 30, tip: 10, bob: 1 }),
        spit({ head: 10, neck: 0.8, lift: -0.8, jaw: 10, fire: 0, size: 0.45 + 0.15 * pulse }),
        {
            bones: { fxAura: { rot: (360 / CHANNEL_POSES) * index, sx: 0.92 + 0.08 * pulse, sy: 0.92 + 0.08 * pulse } },
            effects: { aura: 0.45 + 0.55 * pulse, glow: 0.6 + 0.4 * pulse, orb: 0.5 + 0.3 * pulse },
        }
    )
}

const poses: Record<string, Pose> = {
    // Quick spit: he draws the head back, fire swells in the mouth, then he snaps forward and spits it.
    atk1_draw: layerPoses(beat(0, HOVER), spit({ head: 10, neck: 1.4, lift: -0.8, jaw: 0, fire: 0, size: 0.4 }), { effects: { glow: 0.4 } }),
    atk1_charge: layerPoses(beat(0.25, HOVER), spit({ head: 15, neck: 2, lift: -1.2, jaw: 10, fire: 0, size: 0.55 }), { effects: { glow: 0.8, orb: 0.5 } }),
    atk1_aim: layerPoses(beat(0.5, HOVER), spit({ head: 8, neck: 1.6, lift: -1, jaw: 14, fire: 0, size: 0.75 }), { effects: { glow: 1, orb: 0.8 } }),
    atk1_spit: layerPoses(beat(0.6, HOVER), spit({ head: -8, neck: -2, lift: 1, jaw: 22, fire: 4, size: 1.1 }), { effects: { glow: 1, orb: 1, burst: 0.6 } }),
    atk1_recoil: layerPoses(beat(0.75, HOVER), spit({ head: -3, neck: -0.6, lift: 0.4, jaw: 8, fire: 6, size: 1.1 }), { effects: { glow: 0.3, orb: 0.6, burst: 0.3 } }),

    // Heavy spit: a wing beat lifts him, he swells his chest and rears up, then dives the head and spits
    // a bigger fireball.
    atk2_rise: layerPoses(beat(0.5, POWER), spit({ head: 6, neck: 1, lift: -0.6, jaw: 0, fire: 0, size: 0.4 }), {
        bones: { hover: { y: -1 }, chest: { sx: 1.04, sy: 1.04 } },
        effects: { glow: 0.3 },
    }),
    atk2_puff: layerPoses(beat(0, POWER), spit({ head: 18, neck: 2.2, lift: -1.6, jaw: 12, fire: 0, size: 0.7 }), {
        bones: { chest: { sx: 1.08, sy: 1.08 } },
        effects: { glow: 1, orb: 0.6 },
    }),
    atk2_dive: layerPoses(beat(0.25, POWER), spit({ head: -2, neck: 0.6, lift: -0.4, jaw: 16, fire: 0, size: 1.05 }), {
        views: { side: { body: { rot: -6 } } },
        effects: { glow: 1, orb: 0.9 },
    }),
    atk2_blast: layerPoses(beat(0.5, POWER), spit({ head: -12, neck: -2.6, lift: 1.2, jaw: 26, fire: 4.6, size: 1.35 }), {
        views: { side: { body: { rot: -8 } } },
        effects: { glow: 1, orb: 1, burst: 0.75 },
    }),
    atk2_after: layerPoses(beat(0.7, POWER), spit({ head: -5, neck: -1, lift: 0.6, jaw: 10, fire: 6.6, size: 1.3 }), {
        views: { side: { body: { rot: -4 } } },
        effects: { glow: 0.3, orb: 0.6, burst: 0.35 },
    }),
}

const IDLE_POSES = 4
// The loop starts at the bottom of the beat (wings down, away from the head): the first idle pose is
// also the portrait pose.
for (let index = 0; index < IDLE_POSES; index++) poses[`idle_${index}`] = idle((index / IDLE_POSES + 0.5) % 1)
for (let index = 0; index < FLIGHT_FRAMES; index++) poses[`fly_${index}`] = flight(index)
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
        frames: Array.from({ length: IDLE_POSES }, (_, index) => ({ pose: `idle_${index}` })),
    },
    {
        action: "walking",
        frameRate: 10,
        frames: Array.from({ length: FLIGHT_FRAMES }, (_, index) => ({ pose: `fly_${index}` })),
    },
    {
        action: "attacking1",
        frameRate: 18,
        frames: [
            { pose: "idle_0" },
            { pose: "atk1_draw", hold: 4 },
            { pose: "atk1_charge", hold: 5 },
            { pose: "atk1_aim", hold: 5 },
            { pose: "atk1_spit", impact: true },
            { pose: "atk1_recoil", hold: 2 },
        ],
    },
    {
        action: "attacking2",
        frameRate: 18,
        frames: [
            { pose: "idle_0" },
            { pose: "atk2_rise", hold: 5 },
            { pose: "atk2_puff", hold: 5 },
            { pose: "atk2_dive", hold: 4 },
            { pose: "atk2_blast", impact: true },
            { pose: "atk2_after", hold: 2 },
        ],
    },
    {
        action: "casting",
        frameRate: 14,
        // 13 ticks at 14 fps: the 13 frames of the shooting row at their rate.
        frames: Array.from({ length: CHANNEL_POSES }, (_, index) => ({ pose: `cast_${index}`, hold: index < 3 ? 3 : 2 })),
    },
]

const tail = (p: string) => [`${p}-tail-3`, `${p}-tail-2`, `${p}-tail-1`]
const legs = (p: string) => [`${p}-leg-l`, `${p}-foot-l`, `${p}-leg-r`, `${p}-foot-r`]
const arms = (p: string) => [`${p}-arm-l`, `${p}-claw-l`, `${p}-arm-r`, `${p}-claw-r`]
const fire = (p: string) => [`${p}-glow`, `${p}-fireball`, `${p}-burst`]

export const BANGUELA_SKIN: SkinDef = {
    name: "banguela",
    sources: ["parts/defs.svg", "parts/fx.svg", "parts/front.svg", "parts/back.svg", "parts/side.svg"],
    parts,
    drawOrder: {
        // Tail and wings behind the body; the fire leaves the mouth toward the camera.
        front: ["f-shadow", ...tail("f"), "f-wingtip-l", "f-wing-l", "f-wingtip-r", "f-wing-r", ...legs("f"), "f-body", ...arms("f"), "f-neck", "f-head", "f-jaw", ...fire("f"), "f-embers"],
        // Facing away: the fire is beyond the head; the tail and the wings cover the body.
        back: ["b-shadow", ...fire("b"), ...legs("b"), "b-neck", "b-head", "b-body", ...tail("b"), "b-wingtip-l", "b-wing-l", "b-wingtip-r", "b-wing-r", "b-embers"],
        // Far wing, foreleg and leg behind the body; the near wing over it.
        side: [
            "s-shadow",
            "s-wingtip-r",
            "s-wing-r",
            "s-arm-r",
            "s-claw-r",
            "s-leg-r",
            "s-foot-r",
            ...tail("s"),
            "s-leg-l",
            "s-foot-l",
            "s-body",
            "s-neck",
            "s-head",
            "s-jaw",
            "s-arm-l",
            "s-claw-l",
            "s-wing-l",
            "s-wingtip-l",
            ...fire("s"),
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
        fang: "#e5e7eb",
        fire: "#f97316",
    },
    clips: BANGUELA_CLIPS,
    // The first idle pose (wings at the bottom of the beat), cropped to horns, face and chest with the
    // wing tips outside the corners of the round avatar.
    portrait: { crop: { x: 16, y: 13, size: 32 } },
}
