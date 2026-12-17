import { describe, expect, it } from "vitest"
import { GROK_CLIPS, GROK_POSES, GROK_RIG, GROK_SKIN } from "../../assets-src/creatures/grok/grok.skin"
import { expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { apply, partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME } from "../../src/game/creature/visual/LpcSpritesheetLayout"

// GRI-54 (plan v2, owner decision): Grok fights with a hatchet in each hand and wears a mohawk. The
// two weapons ride a local `weaponL` bone next to the shared `weapon` bone; every frame of every clip
// carries the whole kit. Measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }
/** The kit: slot (part name without the view prefix) and the bone that carries it. */
const KIT = [
    { slot: "hatchet-r", bone: "weapon", hand: "handR" },
    { slot: "hatchet-l", bone: "weaponL", hand: "handL" },
] as const
const FRAME = GROK_RIG.frameSize

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(GROK_RIG, GROK_SKIN, GROK_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

/** The pose names a clip plays, tick by tick. */
function ticks(clip: (typeof GROK_CLIPS)[number]): string[] {
    const expanded = expandClip(clip)
    return expanded.sequence.map((index) => expanded.poses[index])
}

const playedPoses = GROK_CLIPS.map((clip) => ({ action: clip.action, sequence: ticks(clip) }))

describe("Grok's rig holds a hatchet in each hand (GRI-54)", () => {
    it("adds a left weapon bone on the left hand next to the shared right one, gripped at each hand", () => {
        const parentOf = (bone: string) => GROK_RIG.bones.find((entry) => entry.name === bone)?.parent
        for (const { bone, hand } of KIT) {
            expect(parentOf(bone), bone).toBe(hand)
            for (const view of VIEWS) expect(GROK_RIG.joints[view][bone], `${bone} ${view}`).toEqual(GROK_RIG.joints[view][hand])
        }
    })

    it("draws both hatchets and the mohawk in every view, never tied to a pose effect", () => {
        for (const view of VIEWS) {
            const order = GROK_SKIN.drawOrder[view].map((id) => id.slice(PREFIX[view].length + 1))
            for (const { slot, bone } of KIT) {
                expect(order, `${slot} ${view}`).toContain(slot)
                const part = GROK_SKIN.parts.find((entry) => entry.id === `${PREFIX[view]}-${slot}`)!
                expect(part.bone).toBe(bone)
                expect(part.effect, `${slot} ${view}`).toBeUndefined()
            }
            expect(order).toContain("mohawk")
            expect(GROK_SKIN.parts.find((entry) => entry.id === `${PREFIX[view]}-mohawk`)?.bone).toBe("head")
        }
    })

    it.each(playedPoses.map(({ action, sequence }) => [action, sequence] as const))("%s: every frame carries both hatchets in the fists and inside the frame", (_action, sequence) => {
        for (const pose of new Set(sequence)) {
            for (const view of VIEWS) {
                const parts = drawn(pose, view)
                expect(parts, `${pose} ${view}`).toContain("mohawk")
                const world = solveSkeleton(GROK_RIG, GROK_POSES[pose], view)
                for (const { slot, bone, hand } of KIT) {
                    expect(parts, `${pose} ${view}`).toContain(slot)
                    const grip = apply(partMatrix(GROK_RIG, world, view, bone), GROK_RIG.joints[view][bone])
                    const fist = apply(partMatrix(GROK_RIG, world, view, hand), GROK_RIG.joints[view][hand])
                    expect(grip.x, `${slot} ${pose} ${view}`).toBeCloseTo(fist.x, 6)
                    expect(grip.y, `${slot} ${pose} ${view}`).toBeCloseTo(fist.y, 6)
                    // The head of the hatchet, at the far end of the haft below the grip in the rest art.
                    const restGrip = GROK_RIG.joints[view][bone]
                    const head = apply(partMatrix(GROK_RIG, world, view, bone), { x: restGrip.x, y: restGrip.y + 8 })
                    for (const value of [head.x, head.y]) {
                        expect(value, `${slot} head ${pose} ${view}`).toBeGreaterThanOrEqual(0)
                        expect(value, `${slot} head ${pose} ${view}`).toBeLessThanOrEqual(FRAME)
                    }
                }
            }
        }
    })

    it.each([
        ["attacking1", "chop"],
        ["attacking2", "slash"],
    ] as const)("%s keeps the LPC row's length and impact, and its impact frame shows the %s", (action, effect) => {
        const definition = GROK_CLIPS.find((entry) => entry.action === action)!
        const clip = expandClip(definition)
        const sequence = ticks(definition)
        const row = LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
        expect(sequence).toHaveLength(row.usedFramesPerRow)
        expect(clip.impactFrame).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        const impactPose = sequence[clip.impactFrame! - 1]
        for (const view of VIEWS) expect(drawn(impactPose, view), `${impactPose} ${view}`).toContain(effect)
        // The wind-up before the impact does not show it yet.
        expect(drawn(sequence[0], "front")).not.toContain(effect)
    })
})
