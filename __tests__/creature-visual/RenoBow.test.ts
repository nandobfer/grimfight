import { describe, expect, it } from "vitest"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import {
    RENO_ARROW_EFFECTS,
    RENO_BOW,
    RENO_BOW_PART,
    RENO_POSES,
    RENO_RIG,
    RENO_SKIN,
    RENO_STRING_EFFECTS,
    renoBowTips,
    renoReleasePoint,
    type BowDraw,
} from "../../assets-src/creatures/reno/reno.skin"
import { RENO_SHOT_RELEASE } from "../../src/game/creature/visual/RenoBowShot"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { mirrorPoint, viewForDirection } from "../../scripts/creature-rig/skeleton"
import type { Pose, RigView } from "../../scripts/creature-rig/types"

// GRI-61, plan v2: Reno carries a huge ice longbow in every action, direction and in the portrait.
// The bow is identified by its part (bone `weapon`), never by frame position.

const VIEWS: readonly RigView[] = ["front", "back", "side"]
const DIRECTIONS = ["up", "left", "down", "right"] as const
const DRAWS = Object.keys(RENO_BOW.nock) as BowDraw[]
/** Pixels of clearance the bow tips keep from the feet line and from the frame border. */
const CLEARANCE = 2

const effect = (pose: Pose, name: string) => pose.effects?.[name] ?? 0
const renoEntry = CREATURE_RIGS.find((rig) => rig.name === "reno")!
const ORIGIN = { x: renoEntry.origin.x * RENO_RIG.frameSize, y: renoEntry.origin.y * RENO_RIG.frameSize }
const clipFrames = RENO_SKIN.clips.flatMap((clip) => clip.frames.map((frame, index) => ({ clip, frame, index })))

describe("Reno's ice longbow (GRI-61)", () => {
    it("is the exported skin of Reno", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === "reno")!
        expect(entry.rig).toBe(RENO_RIG)
        expect(entry.skin).toBe(RENO_SKIN)
        expect(RENO_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe("handL")
    })

    it("is part of the kit in every frame of every clip (the portrait is the first idle pose), in every view", () => {
        // The portrait is exported from the first idle pose in the front view (docs/creature-rig.md).
        expect(RENO_SKIN.portrait?.pose).toBeUndefined()
        expect(RENO_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose).toBe("idle_0")
        const poses = [...new Set(clipFrames.map(({ frame }) => frame.pose))]
        for (const view of VIEWS) {
            const bow = RENO_SKIN.parts.find((part) => part.view === view && part.id.endsWith(`-${RENO_BOW_PART}`))
            expect(bow, view).toMatchObject({ bone: "weapon", layer: "body" })
            // Never bound to an effect: no pose can hide it.
            expect(bow!.effect).toBeUndefined()
            expect(RENO_SKIN.drawOrder[view]).toContain(bow!.id)
            for (const pose of poses) expect(RENO_POSES[pose], pose).toBeDefined()
        }
    })

    it("always shows exactly one string state, and the arrow only on the string it is nocked on", () => {
        for (const { clip, frame } of clipFrames) {
            const pose = RENO_POSES[frame.pose]
            const strings = DRAWS.filter((draw) => effect(pose, RENO_STRING_EFFECTS[draw]) > 0)
            expect(strings, `${clip.action} ${frame.pose}`).toHaveLength(1)
            for (const draw of DRAWS) {
                if (effect(pose, RENO_ARROW_EFFECTS[draw]) > 0) expect(strings, `${frame.pose} arrow`).toEqual([draw])
            }
        }
    })

    it("releases the arrow on the impact frame of both attacks, after a full draw", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = RENO_SKIN.clips.find((entry) => entry.action === action)!
            const impact = clip.frames.findIndex((frame) => frame.impact)
            const released = RENO_POSES[clip.frames[impact].pose]
            const drawn = RENO_POSES[clip.frames[impact - 1].pose]
            expect(DRAWS.some((draw) => effect(released, RENO_ARROW_EFFECTS[draw]) > 0), `${action} impact`).toBe(false)
            expect(effect(released, RENO_STRING_EFFECTS.rest), `${action} impact`).toBe(1)
            expect(effect(drawn, RENO_ARROW_EFFECTS.full), `${action} before impact`).toBe(1)
            expect(effect(drawn, RENO_STRING_EFFECTS.full), `${action} before impact`).toBe(1)
        }
    })

    it("keeps both tips above the feet line and inside the frame, in every frame and direction", () => {
        const size = RENO_RIG.frameSize
        const poses = [...new Set(clipFrames.map(({ frame }) => frame.pose))]
        for (const name of poses) {
            for (const direction of DIRECTIONS) {
                const { view, mirrored } = viewForDirection(direction)
                for (const tip of renoBowTips(RENO_POSES[name], view)) {
                    const point = mirrored ? mirrorPoint(tip, size) : tip
                    const where = `${name} ${direction} (${point.x.toFixed(1)}, ${point.y.toFixed(1)})`
                    expect(point.y, where).toBeLessThanOrEqual(HUMANOID_FEET.y - CLEARANCE)
                    expect(point.y, where).toBeGreaterThanOrEqual(CLEARANCE)
                    expect(point.x, where).toBeGreaterThanOrEqual(CLEARANCE)
                    expect(point.x, where).toBeLessThanOrEqual(size - CLEARANCE)
                }
            }
        }
    })

    it("the game fires the shard from the release point the skin draws, for each shot and direction", () => {
        for (const shot of ["attacking1", "attacking2"] as const) {
            for (const direction of DIRECTIONS) {
                const point = renoReleasePoint(shot, direction)
                const offset = RENO_SHOT_RELEASE[shot][direction]
                // Frame pixels relative to the sprite origin (the exported entry's origin on the 64x64 frame).
                expect(Math.abs(point.x - ORIGIN.x - offset.x), `${shot} ${direction} x`).toBeLessThanOrEqual(0.1)
                expect(Math.abs(point.y - ORIGIN.y - offset.y), `${shot} ${direction} y`).toBeLessThanOrEqual(0.1)
            }
        }
    })

    it("is a really big bow: tip to tip, half again his height from the ground to the head joint", () => {
        const [top, bottom] = renoBowTips({}, "side")
        const head = RENO_RIG.joints.side.head
        expect(Math.hypot(top.x - bottom.x, top.y - bottom.y)).toBeGreaterThanOrEqual(1.5 * (HUMANOID_FEET.y - head.y))
    })
})
