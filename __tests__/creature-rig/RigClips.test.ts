import { describe, expect, it } from "vitest"
import { clipCycleSeconds, clipImpactFraction, clipProblems, expandClip, RIG_ACTIONS } from "../../scripts/creature-rig/clips"
import { legacyPage, LPC_TIMING_REFERENCE, lpcAttackRowTimingReference, SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { FRANK_ATTACK_ROW } from "../../src/game/creature/classes/FrankAttack"
import { LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME, lpcAttackRowImpactFraction } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import type { ClipDef, PoseLibrary } from "../../scripts/creature-rig/types"

const poses: PoseLibrary = { a: {}, b: {}, c: {}, d: {} }

/** A clip of `ticks` frames whose impact (if any) lands on tick `impactTick` (0-based). */
function clip(action: ClipDef["action"], frameRate: number, ticks: number, impactTick?: number): ClipDef {
    const frames = Array.from({ length: ticks }, (_, index) => ({ pose: "a", impact: index === impactTick }))
    return { action, frameRate, frames }
}

/** A clip set that exactly matches a reference: cycles and impact fractions derived from it. */
function matchingClips(): ClipDef[] {
    return RIG_ACTIONS.map((action) => {
        if (action === "attacking1" || action === "attacking2") {
            const fraction = SVG_TIMING_REFERENCE.impactFractions[action]
            const ticks = 12
            return clip(action, 12, ticks, Math.round(fraction * ticks))
        }
        const frameRate = 10
        return clip(action, frameRate, Math.round(SVG_TIMING_REFERENCE.cycles[action] * frameRate))
    })
}

describe("rig clips", () => {
    it("expands holds into repeated frames and keeps each distinct pose once", () => {
        const expanded = expandClip({
            action: "idle",
            frameRate: 6,
            frames: [
                { pose: "a", hold: 2 },
                { pose: "b" },
                { pose: "c", hold: 3 },
            ],
        })

        expect(expanded.poses).toEqual(["a", "b", "c"])
        expect(expanded.holds).toEqual([2, 1, 3])
        expect(expanded.sequence).toEqual([0, 0, 1, 2, 2, 2])
        expect(clipCycleSeconds(expanded)).toBeCloseTo(expanded.sequence.length / 6, 9)
    })

    it("places the impact on the first played frame of the marked pose (Phaser 1-based index)", () => {
        const expanded = expandClip({
            action: "attacking1",
            frameRate: 12,
            frames: [{ pose: "a", hold: 3 }, { pose: "b", hold: 2, impact: true }, { pose: "c" }],
        })

        expect(expanded.impactFrame).toBe(4)
        expect(expanded.sequence[expanded.impactFrame! - 1]).toBe(1)
        expect(clipImpactFraction(expanded)).toBeCloseTo(3 / expanded.sequence.length, 9)
    })

    it("accepts clips that keep the reference cycles and impact moments", () => {
        expect(clipProblems(matchingClips(), poses, SVG_TIMING_REFERENCE)).toEqual([])
    })

    it("fails when an attack has no impact or more than one", () => {
        const none = matchingClips().map((entry) => (entry.action === "attacking1" ? { ...entry, frames: entry.frames.map((frame) => ({ ...frame, impact: false })) } : entry))
        const twice = matchingClips().map((entry) => (entry.action === "attacking2" ? { ...entry, frames: entry.frames.map((frame) => ({ ...frame, impact: true })) } : entry))

        expect(clipProblems(none, poses, SVG_TIMING_REFERENCE).join()).toMatch(/attacking1: expected exactly one impact/)
        expect(clipProblems(twice, poses, SVG_TIMING_REFERENCE).join()).toMatch(/attacking2: expected exactly one impact/)
    })

    it("fails when an attack lands at another moment than the reference", () => {
        const shifted = matchingClips().map((entry) =>
            entry.action === "attacking1" ? { ...entry, frames: [{ pose: "b", hold: 2 }, ...entry.frames.slice(1)] } : entry
        )
        expect(clipProblems(shifted, poses, SVG_TIMING_REFERENCE).join()).toMatch(/attacking1: impact lands at/)
    })

    it("keeps an LPC class's own attack row: both attacks land at its impact moment, loops keep the LPC timing (GRI-60)", () => {
        const row = FRANK_ATTACK_ROW
        const reference = lpcAttackRowTimingReference(row)
        expect(reference.cycles).toEqual(LPC_TIMING_REFERENCE.cycles)
        expect(reference.impactFractions.attacking1).toBeCloseTo(lpcAttackRowImpactFraction(row), 9)
        expect(reference.impactFractions.attacking2).toBeCloseTo(lpcAttackRowImpactFraction(row), 9)

        const ticks = row.usedFramesPerRow
        const clips = RIG_ACTIONS.map((action) => {
            if (action === "attacking1" || action === "attacking2") return clip(action, 10, ticks, row.impactFrame - 1)
            return clip(action, 10, Math.round(reference.cycles[action] * 10))
        })
        expect(clipProblems(clips, poses, reference)).toEqual([])
        // The default LPC impact is another moment: the same clips no longer fit the class's row.
        const atDefault = clips.map((entry) => (entry.action === "attacking2" ? clip("attacking2", 10, ticks, LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME - 1) : entry))
        expect(clipProblems(atDefault, poses, reference).join()).toMatch(/attacking2: impact lands at/)
    })

    it("counts an LPC class's own attack row once in the frames the legacy sheet plays", () => {
        const measured = { width: 832, height: 3456 }
        const withRow = legacyPage("lpc", measured, FRANK_ATTACK_ROW)
        const without = legacyPage("lpc", measured)
        expect(withRow).toMatchObject({ width: without.width, height: without.height })
        expect(withRow.playedFrames).toBeLessThan(without.playedFrames)
        expect(withRow.playedFrames % 4).toBe(0)
    })

    it("fails when a loop lasts more than one tick longer or shorter than the reference", () => {
        const longer = matchingClips().map((entry) => (entry.action === "walking" ? { ...entry, frames: [...entry.frames, { pose: "a", hold: 2 }] } : entry))
        const oneTick = matchingClips().map((entry) => (entry.action === "walking" ? { ...entry, frames: [...entry.frames, { pose: "a" }] } : entry))

        expect(clipProblems(longer, poses, SVG_TIMING_REFERENCE).join()).toMatch(/walking: loop lasts/)
        expect(clipProblems(oneTick, poses, SVG_TIMING_REFERENCE)).toEqual([])
    })

    it("fails on missing actions, unknown poses, invalid holds and impacts outside attacks", () => {
        const clips = matchingClips().filter((entry) => entry.action !== "casting")
        clips[0] = { ...clips[0], frames: [{ pose: "missing", impact: true }] }
        clips[1] = { ...clips[1], frames: [{ pose: "a", hold: 0 }] }

        const problems = clipProblems(clips, poses, SVG_TIMING_REFERENCE).join("\n")
        expect(problems).toMatch(/casting: expected one clip, found 0/)
        expect(problems).toMatch(/unknown pose "missing"/)
        expect(problems).toMatch(/hold of "a" must be a positive integer/)
        expect(problems).toMatch(/only attacks carry an impact pose/)
    })

    it("reports a non-finite hold without trying to expand it", () => {
        for (const hold of [Number.POSITIVE_INFINITY, Number.NaN, 1.5]) {
            const clips = matchingClips().map((entry) => (entry.action === "walking" ? { ...entry, frames: [{ pose: "a", hold }, ...entry.frames] } : entry))

            expect(clipProblems(clips, poses, SVG_TIMING_REFERENCE).join()).toMatch(/walking: hold of "a" must be a positive integer/)
            expect(() => expandClip(clips.find((entry) => entry.action === "walking")!)).toThrow(/positive integer/)
        }
    })
})
