import { describe, expect, it } from "vitest"
import {
    FANDRAL_CLIPS,
    FANDRAL_PAW_LEGS,
    FANDRAL_PAWS,
    FANDRAL_POSE_SUPPORT,
    FANDRAL_POSES,
    FANDRAL_RIG,
    FANDRAL_SKIN,
    fandralKitParts,
    plantPaws,
} from "../../assets-src/creatures/fandral/fandral.skin"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { apply, rootContact, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { PORTRAIT_HEAD_BONE } from "../../scripts/creature-rig/portrait"
import type { Pose, RigView } from "../../scripts/creature-rig/types"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-69: Fandral, the black fire cat of fandral.svg, is a quadruped on a feline rig of his own. His rig,
// poses and ground compensation live in his skin; these checks run on the pure rig engine.
const views: readonly RigView[] = ["front", "back", "side"]
const EPSILON = 1e-6

function pawY(pose: Pose, view: RigView, paw: string): number {
    return apply(solveSkeleton(FANDRAL_RIG, pose, view).get(paw)!, { x: 0, y: 0 }).y
}

describe("Fandral feline rig (GRI-69)", () => {
    it("stands on the shared feet pivot and keeps the head bone the portrait exporter needs", () => {
        expect(FANDRAL_RIG.rootBone).toBe("root")
        for (const view of views) expect(FANDRAL_RIG.joints[view].root).toEqual(HUMANOID_FEET)
        expect(FANDRAL_RIG.bones.map((bone) => bone.name)).toContain(PORTRAIT_HEAD_BONE)
        for (const direction of ["up", "left", "down", "right"] as const) {
            for (const pose of Object.values(FANDRAL_POSES)) expect(rootContact(FANDRAL_RIG, pose, direction)).toEqual(HUMANOID_FEET)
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

    it("wears the whole kit (paw flames, tail flame, fire eyes, ember rune) in every frame of every clip", () => {
        for (const clip of FANDRAL_CLIPS) {
            for (const frame of clip.frames) {
                for (const view of views) {
                    const drawn = new Set(visibleParts(FANDRAL_RIG, FANDRAL_SKIN, FANDRAL_POSES[frame.pose], view).map(({ part }) => part.id))
                    for (const part of fandralKitParts(view)) expect(drawn.has(part), `${clip.action} ${frame.pose} ${view} ${part}`).toBe(true)
                }
            }
        }
    })

    it("shows the fire claw only on the first attack and the tail sweep only on the second", () => {
        const effectFrames = (action: string, effect: string) =>
            FANDRAL_CLIPS.find((clip) => clip.action === action)!.frames.filter((frame) => (FANDRAL_POSES[frame.pose].effects?.[effect] ?? 0) > 0)
        expect(effectFrames("attacking1", "slash").some((frame) => frame.impact)).toBe(true)
        expect(effectFrames("attacking2", "tailArc").some((frame) => frame.impact)).toBe(true)
        expect(effectFrames("attacking1", "tailArc")).toEqual([])
        expect(effectFrames("attacking2", "slash")).toEqual([])
        expect(effectFrames("casting", "ring").length).toBeGreaterThan(0)
    })

    it("keeps every support paw on the ground and every other paw lifted, in every pose and view", () => {
        const names = Object.keys(FANDRAL_POSES)
        expect(Object.keys(FANDRAL_POSE_SUPPORT).sort()).toEqual([...names].sort())
        for (const name of names) {
            const support = FANDRAL_POSE_SUPPORT[name]
            for (const view of views) {
                for (const paw of FANDRAL_PAWS) {
                    const rest = FANDRAL_RIG.joints[view][paw].y
                    const y = pawY(FANDRAL_POSES[name], view, paw)
                    if (support.includes(paw)) expect(Math.abs(y - rest), `${name} ${view} ${paw}`).toBeLessThan(EPSILON)
                    else expect(y, `${name} ${view} ${paw} is lifted`).toBeLessThan(rest)
                }
            }
        }
    })

    it("plantPaws puts sunk support paws back on the ground through their legs, and never touches a striking paw", () => {
        // A crouch with the near fore paw raised: without compensation the support paws sink.
        const raw: Pose = { bones: { pelvis: { y: 1.5 }, forePawL: { y: -3, rot: 12 } }, views: { side: { pelvis: { x: 2 }, torso: { rot: 4 } } } }
        const support = FANDRAL_PAWS.filter((paw) => paw !== "forePawL")
        for (const view of views) {
            for (const paw of support) expect(pawY(raw, view, paw), `${view} ${paw} sinks without plantPaws`).toBeGreaterThan(FANDRAL_RIG.joints[view][paw].y)
        }

        const planted = plantPaws(raw, support)
        for (const view of views) {
            for (const paw of support) expect(Math.abs(pawY(planted, view, paw) - FANDRAL_RIG.joints[view][paw].y), `${view} ${paw}`).toBeLessThan(EPSILON)
            // The striking paw keeps exactly its raw placement and angle.
            const rawWorld = solveSkeleton(FANDRAL_RIG, raw, view).get("forePawL")!
            const plantedWorld = solveSkeleton(FANDRAL_RIG, planted, view).get("forePawL")!
            plantedWorld.forEach((value, index) => expect(value).toBeCloseTo(rawWorld[index], 9))
            // The compensation moves legs, never paws.
            for (const paw of FANDRAL_PAWS) expect(planted.views?.[view]?.[paw]).toEqual(raw.views?.[view]?.[paw])
            expect(planted.views?.[view]?.[FANDRAL_PAW_LEGS.forePawL]).toBeUndefined()
        }
    })
})
