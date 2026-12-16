import { describe, expect, it } from "vitest"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { VANIA_POSES, VANIA_RIG, VANIA_SKIN } from "../../assets-src/creatures/vania/vania.skin"
import { clipImpactFraction, clipProblems, expandClip, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { legacyPage, LPC_TIMING_REFERENCE, lpcTimingReference } from "../../scripts/creature-rig/reference"
import { apply, mirrorPoint, rootContact, solveSkeleton, viewForDirection } from "../../scripts/creature-rig/skeleton"
import { VANIA_ATLAS_MUZZLE, type VaniaAttack } from "../../src/game/creature/classes/VaniaCrossbow"
import { LPC_SPRITESHEET_ANIMATIONS, lpcAttackRowImpactFraction, lpcSpritesheetAnimation, VANIA_ATTACK_ROW, VANIA_ATTACK_ROWS } from "../../src/game/creature/visual/LpcSpritesheetLayout"

// GRI-58: Vania's rig clips keep the timing of the class contract, not the default LPC attacks.

/** The prod of the crossbow (where the string snaps), in the weapon bone's space: `va-crossbow` in parts/defs.svg. */
const VANIA_CROSSBOW_PROD = { x: 0, y: 9 }

const entry = CREATURE_RIGS.find((rig) => rig.name === "vania")!

describe("Vania rig entry and clips", () => {
    it("replaces the LPC sheet with an atlas of its own name and keeps the crossbow row's timing", () => {
        expect(entry).toMatchObject({
            kind: "character",
            texturePath: "spritesheets/characters/vania-rig.png",
            atlasPath: "spritesheets/characters/vania-rig.json",
            portraitPath: "portraits/vania-rig.webp",
            legacy: { path: "spritesheets/characters/vania.png", layout: "lpc", attacks: VANIA_ATTACK_ROWS },
        })
        expect(entry.timing).toEqual(lpcTimingReference(VANIA_ATTACK_ROWS))
        expect(entry.timing.cycles).toEqual(LPC_TIMING_REFERENCE.cycles)
    })

    it("lands both attacks at the crossbow row's impact moment, with every check of the exporter passing", () => {
        expect(clipProblems(VANIA_SKIN.clips, VANIA_POSES, entry.timing)).toEqual([])
        for (const clip of VANIA_SKIN.clips.filter((candidate) => candidate.action.startsWith("attacking"))) {
            expect(clipImpactFraction(expandClip(clip))).toBeCloseTo(lpcAttackRowImpactFraction(VANIA_ATTACK_ROW), 9)
            // Frame for frame with the legacy row: the preview steps both sides in phase, impact on the same step.
            expect(expandClip(clip).sequence, clip.action).toHaveLength(VANIA_ATTACK_ROW.usedFramesPerRow)
            expect(expandClip(clip).impactFrame, clip.action).toBe(VANIA_ATTACK_ROW.impactFrame)
        }
    })

    it("rejects the clips against any other impact moment (the default LPC attacks or a moved row impact)", () => {
        expect(clipProblems(VANIA_SKIN.clips, VANIA_POSES, LPC_TIMING_REFERENCE).join("\n")).toMatch(/attacking[12]: impact lands at/)
        const moved = lpcTimingReference({ attacking1: { ...VANIA_ATTACK_ROW, impactFrame: VANIA_ATTACK_ROW.impactFrame - 1 }, attacking2: { ...VANIA_ATTACK_ROW, impactFrame: VANIA_ATTACK_ROW.impactFrame - 1 } })
        expect(clipProblems(VANIA_SKIN.clips, VANIA_POSES, moved).join("\n")).toMatch(/attacking1: impact lands at[\s\S]*attacking2: impact lands at/)
    })

    it("anticipates each shot for at least two ticks and follows through after it", () => {
        for (const clip of VANIA_SKIN.clips.filter((candidate) => candidate.action.startsWith("attacking"))) {
            const expanded = expandClip(clip)
            const impactPose = expanded.sequence[expanded.impactFrame! - 1]
            const before = expanded.sequence.slice(0, expanded.impactFrame! - 1)
            expect(before.length, clip.action).toBeGreaterThanOrEqual(2)
            expect(expanded.sequence.slice(expanded.impactFrame! - 1).some((pose) => pose !== impactPose), clip.action).toBe(true)
        }
    })

    it("launches the bolt from the crossbow the atlas draws on each impact frame (the game's table matches the rig)", () => {
        for (const clip of VANIA_SKIN.clips.filter((candidate): candidate is typeof candidate & { action: VaniaAttack } => candidate.action.startsWith("attacking"))) {
            const expanded = expandClip(clip)
            const pose = VANIA_POSES[expanded.poses[expanded.sequence[expanded.impactFrame! - 1]]]
            for (const direction of RIG_DIRECTIONS) {
                const { view, mirrored } = viewForDirection(direction)
                const prod = apply(solveSkeleton(VANIA_RIG, pose, view).get("weapon")!, VANIA_CROSSBOW_PROD)
                const point = mirrored ? mirrorPoint(prod, VANIA_RIG.frameSize) : prod
                const origin = { x: VANIA_RIG.frameSize * entry.origin.x, y: VANIA_RIG.frameSize * entry.origin.y }
                const offset = VANIA_ATLAS_MUZZLE[clip.action][direction]
                expect(Math.abs(origin.x + offset.x - point.x), `${clip.action} ${direction} x`).toBeLessThanOrEqual(0.5)
                expect(Math.abs(origin.y + offset.y - point.y), `${clip.action} ${direction} y`).toBeLessThanOrEqual(0.5)
            }
        }
    })

    it("keeps the ground contact on the feet pivot in every pose and direction", () => {
        for (const clip of VANIA_SKIN.clips) {
            for (const frame of clip.frames) {
                for (const direction of RIG_DIRECTIONS) expect(rootContact(VANIA_RIG, VANIA_POSES[frame.pose], direction), `${frame.pose} ${direction}`).toEqual(HUMANOID_FEET)
            }
        }
    })

    it("counts the frames of the legacy page once per row the class plays", () => {
        const measured = { width: 832, height: 3456 }
        const own = legacyPage("lpc", measured, VANIA_ATTACK_ROWS).playedFrames
        const loops = lpcSpritesheetAnimation("idle").usedFramesPerRow + lpcSpritesheetAnimation("walking").usedFramesPerRow
        expect(own).toBe((loops + VANIA_ATTACK_ROW.usedFramesPerRow) * 4)
        expect(legacyPage("lpc", measured).playedFrames).toBe(LPC_SPRITESHEET_ANIMATIONS.reduce((sum, animation) => sum + animation.usedFramesPerRow, 0) * 4)
    })
})
