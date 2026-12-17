import { describe, expect, it } from "vitest"
import {
    RAGNAROS_CLIPS,
    RAGNAROS_KIT,
    RAGNAROS_LEG_BONES,
    RAGNAROS_POSES,
    RAGNAROS_RIG,
    RAGNAROS_SKIN,
    RAGNAROS_TAIL_EFFECTS,
} from "../../assets-src/creatures/ragnaros/ragnaros.skin"
import { expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import type { RigView } from "../../scripts/creature-rig/types"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-71: Ragnaros on the rig, measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(RAGNAROS_RIG, RAGNAROS_SKIN, RAGNAROS_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

describe("Ragnaros rig clips keep ragnaros.svg frame by frame", () => {
    it.each(SVG_SPRITESHEET_ANIMATIONS.map((animation) => [animation.key, animation] as const))("%s: same ticks as the legacy row", (key, animation) => {
        const clip = expandClip(RAGNAROS_CLIPS.find((entry) => entry.action === key)!)
        expect(clip.sequence).toHaveLength(animation.usedFramesPerRow)
    })

    it.each(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES))("%s lands on the legacy impact frame", (key, impact) => {
        const clip = expandClip(RAGNAROS_CLIPS.find((entry) => entry.action === key)!)
        expect(clip.impactFrame).toBe(impact)
        // At least two ticks of anticipation before the impact, and a follow-through after it.
        expect(impact - 1).toBeGreaterThanOrEqual(2)
        expect(clip.sequence.length).toBeGreaterThan(impact)
    })

    it("exports with the SVG timing reference next to ragnaros.svg, without overflow or flight", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === "ragnaros")!
        expect(entry.timing).toEqual(SVG_TIMING_REFERENCE)
        expect(entry.legacy).toMatchObject({ path: "spritesheets/characters/ragnaros.svg", layout: "svg" })
        expect(entry.texturePath).toBe("spritesheets/characters/ragnaros.png")
        expect(entry.portraitPath).toBe("portraits/ragnaros-rig.webp")
        expect(entry.drawMargins).toBeUndefined()
        expect(entry.locomotion).toBeUndefined()
    })
})

describe("Ragnaros wears his whole kit in every frame", () => {
    const played = [...new Set(RAGNAROS_CLIPS.flatMap((clip) => clip.frames.map((frame) => frame.pose)))]

    it.each(played)("%s: the hammer, head, flames, torso and both fists in every view", (pose) => {
        for (const view of VIEWS) expect(drawn(pose, view), `${pose} ${view}`).toEqual(expect.arrayContaining([...RAGNAROS_KIT]))
    })

    it.each(played)("%s: exactly one lava flow under him in every view", (pose) => {
        for (const view of VIEWS) {
            const flows = drawn(pose, view).filter((part) => part.startsWith("tail-"))
            expect(flows, `${pose} ${view}`).toHaveLength(1)
        }
        const on = RAGNAROS_TAIL_EFFECTS.filter((effect) => (RAGNAROS_POSES[pose].effects?.[effect] ?? 0) > 0)
        expect(on, pose).toHaveLength(1)
    })

    it("the column ripples: the clips play all three legacy flows", () => {
        const flows = new Set(played.flatMap((pose) => RAGNAROS_TAIL_EFFECTS.filter((effect) => (RAGNAROS_POSES[pose].effects?.[effect] ?? 0) > 0)))
        expect(flows).toEqual(new Set(RAGNAROS_TAIL_EFFECTS))
    })

    it("has no legs: no part is bound to a leg bone, and the lava column hangs from the pelvis", () => {
        const legs = new Set<string>(RAGNAROS_LEG_BONES)
        expect(RAGNAROS_SKIN.parts.filter((part) => legs.has(part.bone))).toEqual([])
        const column = RAGNAROS_SKIN.parts.filter((part) => part.id.includes("-tail-"))
        expect(column.length).toBe(RAGNAROS_TAIL_EFFECTS.length * VIEWS.length)
        for (const part of column) expect(part.bone, part.id).toBe("pelvis")
        // The pool under him is ground, never body: the feet-line rule does not count it.
        for (const view of VIEWS) expect(RAGNAROS_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-pool`)?.layer).toBe("shadow")
    })

    it("holds Sulfuras in one hand, the same in every view", () => {
        const hammer = RAGNAROS_SKIN.parts.filter((part) => part.id.endsWith("-hammer"))
        expect(hammer.map((part) => part.bone)).toEqual(VIEWS.map(() => "weapon"))
        expect(RAGNAROS_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe("handR")
    })
})
