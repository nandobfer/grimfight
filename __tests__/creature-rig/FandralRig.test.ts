import { describe, expect, it } from "vitest"
import {
    FANDRAL_CLIPS,
    FANDRAL_POSES,
    FANDRAL_RIG,
    FANDRAL_SCALE,
    FANDRAL_SKIN,
    fandralKitParts,
} from "../../assets-src/creatures/fandral/fandral.skin"
import { QUADRUPED_BONES, QUADRUPED_FEET } from "../../assets-src/creatures/rig/quadruped"
import { clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { apply, rootContact, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { PORTRAIT_HEAD_BONE } from "../../scripts/creature-rig/portrait"
import type { RigView } from "../../scripts/creature-rig/types"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_IMPACT_FRAMES,
    svgSpritesheetCycleSeconds,
    svgSpritesheetFrameRate,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-69: Fandral is the fire cat of the Druid of the Flame, on the shared quadruped rig of Helyna's
// forms. His poses come from the shared library; his clips keep the timing of fandral.svg. These
// checks run on the pure rig engine.
const views: readonly RigView[] = ["front", "back", "side"]
const PAWS = ["frontPawL", "frontPawR", "hindPawL", "hindPawR"] as const

/** Angle (radians) of a bone's x axis in the solved side view. */
function sideAngle(pose: (typeof FANDRAL_POSES)[string], bone: string): number {
    const world = solveSkeleton(FANDRAL_RIG, pose, "side").get(bone)!
    const origin = apply(world, { x: 0, y: 0 })
    const axis = apply(world, { x: 1, y: 0 })
    return Math.atan2(axis.y - origin.y, axis.x - origin.x)
}

describe("Fandral on the quadruped rig (GRI-69)", () => {
    it("uses the bones of the shared quadruped rig, stands on its feet pivot and keeps the head bone of the portrait", () => {
        expect(FANDRAL_RIG.bones).toBe(QUADRUPED_BONES)
        expect(FANDRAL_RIG.rootBone).toBe("root")
        for (const view of views) expect(FANDRAL_RIG.joints[view].root).toEqual(QUADRUPED_FEET)
        expect(FANDRAL_RIG.bones.map((bone) => bone.name)).toContain(PORTRAIT_HEAD_BONE)
        for (const direction of ["up", "left", "down", "right"] as const) {
            for (const pose of Object.values(FANDRAL_POSES)) expect(rootContact(FANDRAL_RIG, pose, direction)).toEqual(QUADRUPED_FEET)
        }
    })

    it("keeps every clip of fandral.svg: frame count, impact frame and loop timing", () => {
        expect(clipProblems(FANDRAL_CLIPS, FANDRAL_POSES, SVG_TIMING_REFERENCE)).toEqual([])
        for (const legacy of SVG_SPRITESHEET_ANIMATIONS) {
            const clip = FANDRAL_CLIPS.find((entry) => entry.action === legacy.key)!
            const expanded = expandClip(clip)
            expect(expanded.sequence, legacy.key).toHaveLength(legacy.usedFramesPerRow)
            if (legacy.key === "attacking1" || legacy.key === "attacking2") expect(expanded.impactFrame, legacy.key).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[legacy.key])
            else expect(expanded.impactFrame, legacy.key).toBeUndefined()
        }
    })

    it("plays every loop for exactly as long as its fandral.svg row, at the row rate", () => {
        // No tolerance: a clip regenerated at another rate (idle at 4 fps instead of the row rate) fails here.
        for (const legacy of SVG_SPRITESHEET_ANIMATIONS) {
            const clip = FANDRAL_CLIPS.find((entry) => entry.action === legacy.key)!
            expect(clip.frameRate, legacy.key).toBe(svgSpritesheetFrameRate(legacy.usedFramesPerRow))
            expect(expandClip(clip).sequence.length / clip.frameRate, legacy.key).toBeCloseTo(svgSpritesheetCycleSeconds(legacy.key), 12)
        }
    })

    it("wears the whole kit (crest, mane, flame ears and eyes, claws, tail flame) in every frame of every clip and view", () => {
        expect(fandralKitParts("front")).toContain("f-rump")
        for (const view of ["back", "side"] as const) expect(fandralKitParts(view)).toContain(`${view === "back" ? "b" : "s"}-tail-tip`)
        for (const clip of FANDRAL_CLIPS) {
            for (const frame of clip.frames) {
                for (const view of views) {
                    const drawn = new Set(visibleParts(FANDRAL_RIG, FANDRAL_SKIN, FANDRAL_POSES[frame.pose], view).map(({ part }) => part.id))
                    for (const part of fandralKitParts(view)) expect(drawn.has(part), `${clip.action} ${frame.pose} ${view} ${part}`).toBe(true)
                }
            }
        }
    })

    it("draws his own fire effects, not the shared ones", () => {
        expect(FANDRAL_SKIN.sources).toContain("parts/fx.svg")
        expect(FANDRAL_SKIN.sources).not.toContain("../rig/quadrupedFx.svg")
    })

    it("shows the fire claws only on the first attack, the fire bite only on the second and the ring of fire only while casting", () => {
        const effectFrames = (action: string, effect: string) =>
            FANDRAL_CLIPS.find((clip) => clip.action === action)!.frames.filter((frame) => (FANDRAL_POSES[frame.pose].effects?.[effect] ?? 0) > 0)
        const actions = FANDRAL_CLIPS.map((clip) => clip.action)
        const only = { swipe: "attacking1", bite: "attacking2", roar: "casting" } as const
        for (const [effect, action] of Object.entries(only)) {
            expect(effectFrames(action, effect).length, `${effect} in ${action}`).toBeGreaterThan(0)
            for (const other of actions.filter((name) => name !== action)) expect(effectFrames(other, effect), `${effect} in ${other}`).toEqual([])
        }
        expect(effectFrames("attacking1", "swipe").some((frame) => frame.impact)).toBe(true)
        expect(effectFrames("attacking2", "bite").some((frame) => frame.impact)).toBe(true)
    })

    it("draws the figure at FANDRAL_SCALE from the feet in every pose", () => {
        expect(FANDRAL_SCALE).toBeGreaterThan(1)
        for (const [name, pose] of Object.entries(FANDRAL_POSES)) expect(pose.bones?.root, name).toMatchObject({ sx: FANDRAL_SCALE, sy: FANDRAL_SCALE })
    })

    it("keeps the pads of every paw flat in the side view (the shared planted paws)", () => {
        // Level pads: each paw ends with the same angle as the root, whatever the legs and spine do.
        for (const [name, pose] of Object.entries(FANDRAL_POSES)) {
            const ground = sideAngle(pose, "root")
            for (const paw of PAWS) expect(sideAngle(pose, paw) - ground, `${name} ${paw}`).toBeCloseTo(0, 9)
        }
    })
})
