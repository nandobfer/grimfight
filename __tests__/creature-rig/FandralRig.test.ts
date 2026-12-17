import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
    FANDRAL_CLIPS,
    FANDRAL_POSES,
    FANDRAL_RIG,
    FANDRAL_SCALE,
    FANDRAL_SKIN,
    FLAME_PHASES,
    fandralFlamePart,
    fandralFlamePlaces,
    fandralKitParts,
    flamePhaseIndex,
    withFlamePhases,
} from "../../assets-src/creatures/fandral/fandral.skin"
import { QUADRUPED_BONES, QUADRUPED_FEET } from "../../assets-src/creatures/rig/quadruped"
import { clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { apply, rootContact, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { PORTRAIT_HEAD_BONE } from "../../scripts/creature-rig/portrait"
import type { ClipDef, RigView } from "../../scripts/creature-rig/types"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_IMPACT_FRAMES,
    svgSpritesheetCycleSeconds,
    svgSpritesheetFrameRate,
} from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-69: Fandral is the black cat of fandral.svg as the Druid of the Flame, on the shared quadruped
// rig of Helyna's forms. His poses come from the shared library; his clips keep the timing of
// fandral.svg, and his flames flicker in every frame (plan v3). These checks run on the pure rig engine.
const views: readonly RigView[] = ["front", "back", "side"]
const PAWS = ["frontPawL", "frontPawR", "hindPawL", "hindPawR"] as const
const LOOPS = ["idle", "walking", "casting"] as const

/** Angle (radians) of a bone's x axis in the solved side view. */
function sideAngle(pose: (typeof FANDRAL_POSES)[string], bone: string): number {
    const world = solveSkeleton(FANDRAL_RIG, pose, "side").get(bone)!
    const origin = apply(world, { x: 0, y: 0 })
    const axis = apply(world, { x: 1, y: 0 })
    return Math.atan2(axis.y - origin.y, axis.x - origin.x)
}

/** Pose names a clip plays, one per frame (holds expanded). */
function playedPoses(clip: ClipDef): string[] {
    const expanded = expandClip(clip)
    return expanded.sequence.map((index) => expanded.poses[index])
}

/** Phase suffix lit for each flame of `view` in a pose: one entry per place, listing every lit phase. */
function litPhases(pose: string, view: RigView): Map<string, string[]> {
    const drawn = new Set(visibleParts(FANDRAL_RIG, FANDRAL_SKIN, FANDRAL_POSES[pose], view).map(({ part }) => part.id))
    return new Map(fandralFlamePlaces(view).map((place) => [place, FLAME_PHASES.filter(({ suffix }) => drawn.has(fandralFlamePart(view, place, suffix))).map(({ suffix }) => suffix)]))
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

    it("keeps the frame count and impact frame of fandral.svg in both attacks, the walk and the cast", () => {
        expect(clipProblems(FANDRAL_CLIPS, FANDRAL_POSES, SVG_TIMING_REFERENCE)).toEqual([])
        for (const legacy of SVG_SPRITESHEET_ANIMATIONS) {
            const expanded = expandClip(FANDRAL_CLIPS.find((entry) => entry.action === legacy.key)!)
            if (legacy.key === "attacking1" || legacy.key === "attacking2") expect(expanded.impactFrame, legacy.key).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[legacy.key])
            else expect(expanded.impactFrame, legacy.key).toBeUndefined()
            // The idle loop is the one exception (plan v3, D4): more frames in the same loop length.
            if (legacy.key !== "idle") expect(expanded.sequence, legacy.key).toHaveLength(legacy.usedFramesPerRow)
        }
        expect(expandClip(FANDRAL_CLIPS.find((clip) => clip.action === "idle")!).sequence.length).toBeGreaterThan(SVG_SPRITESHEET_ANIMATIONS.find((row) => row.key === "idle")!.usedFramesPerRow)
    })

    it("plays every loop for exactly as long as its fandral.svg row, at the row rate except the finer idle", () => {
        // No tolerance: a clip regenerated at another rate (idle at 4 fps instead of the row rate) fails here.
        for (const legacy of SVG_SPRITESHEET_ANIMATIONS) {
            const clip = FANDRAL_CLIPS.find((entry) => entry.action === legacy.key)!
            if (legacy.key !== "idle") expect(clip.frameRate, legacy.key).toBe(svgSpritesheetFrameRate(legacy.usedFramesPerRow))
            expect(expandClip(clip).sequence.length / clip.frameRate, legacy.key).toBeCloseTo(svgSpritesheetCycleSeconds(legacy.key), 12)
        }
    })

    it("wears the whole fur kit (body, head with its fire eyes, paws with their claws, tail) in every frame of every clip and view", () => {
        for (const view of ["back", "side"] as const) expect(fandralKitParts(view)).toContain(`${view === "back" ? "b" : "s"}-tail-tip`)
        for (const clip of FANDRAL_CLIPS) {
            for (const pose of playedPoses(clip)) {
                for (const view of views) {
                    const drawn = new Set(visibleParts(FANDRAL_RIG, FANDRAL_SKIN, FANDRAL_POSES[pose], view).map(({ part }) => part.id))
                    for (const part of fandralKitParts(view)) expect(drawn.has(part), `${clip.action} ${pose} ${view} ${part}`).toBe(true)
                }
            }
        }
    })

    it("burns every flame (crest, mane, ears, tail, four paws) in exactly one phase in every frame of every clip and view", () => {
        expect(fandralFlamePlaces("front")).toEqual(expect.arrayContaining(["rump", "collar", "head"]))
        for (const view of ["back", "side"] as const) expect(fandralFlamePlaces(view)).toContain("tail-tip")
        for (const clip of FANDRAL_CLIPS) {
            for (const pose of playedPoses(clip)) {
                for (const view of views) {
                    for (const [place, phases] of litPhases(pose, view)) expect(phases, `${clip.action} ${pose} ${view} ${place}`).toHaveLength(1)
                }
            }
        }
    })

    it("changes the flame phase on every frame, held poses and the loop's wrap included, and goes through all three phases", () => {
        for (const clip of FANDRAL_CLIPS) {
            const played = playedPoses(clip)
            const phases = played.map((pose) => litPhases(pose, "side").get("tail-tip")![0])
            const pairs = phases.map((phase, index) => [phase, phases[index + 1]] as const).slice(0, -1)
            if ((LOOPS as readonly string[]).includes(clip.action)) pairs.push([phases[phases.length - 1], phases[0]])
            for (const [index, [current, next]] of pairs.entries()) expect(next, `${clip.action} frame ${index + 1}`).not.toBe(current)
            expect(new Set(phases).size, clip.action).toBe(FLAME_PHASES.length)
        }
    })

    it("phases a clip without changing its ticks or its impact (withFlamePhases)", () => {
        const clip: ClipDef = { action: "attacking1", frameRate: 10, frames: [{ pose: "idle_0", hold: 3 }, { pose: "swipe_hit", impact: true }, { pose: "idle_0" }] }
        const poses = { idle_0: {}, swipe_hit: { effects: { swipe: 1 } } }
        const phased = withFlamePhases([clip], poses)
        const before = expandClip(clip)
        const after = expandClip(phased.clips[0])
        expect(after.sequence).toHaveLength(before.sequence.length)
        expect(after.impactFrame).toBe(before.impactFrame)
        expect(after.poses.map((pose) => pose.split("@")[0])).toEqual(["idle_0", "idle_0", "idle_0", "swipe_hit", "idle_0"])
        expect(phased.poses["swipe_hit@a"].effects).toMatchObject({ swipe: 1, flameA: 1 })
        for (let count = 2; count <= 12; count++) {
            const sequence = Array.from({ length: count }, (_, index) => flamePhaseIndex(index, count))
            for (let index = 0; index < count; index++) expect(sequence[(index + 1) % count], `${count}: ${index}`).not.toBe(sequence[index])
        }
    })

    it("paints the fur black, with no fire in the body parts: the flames are parts of their own", () => {
        const dir = join(process.cwd(), "assets-src/creatures/fandral/parts")
        for (const view of views) {
            const source = readFileSync(join(dir, `${view}.svg`), "utf8")
            expect(source, view).not.toMatch(/fd-tongue|fd-fx-fire/)
        }
        expect(FANDRAL_SKIN.sources).toContain("parts/flames.svg")
        for (const part of FANDRAL_SKIN.parts.filter((entry) => entry.id.includes("-flame-"))) expect(part.layer, part.id).toBe("fx")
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
