import { describe, expect, it } from "vitest"
import {
    CLOVER_CLIPS,
    CLOVER_CRACK_EFFECT,
    CLOVER_KIT,
    CLOVER_POSES,
    CLOVER_RIG,
    CLOVER_SKIN,
    CLOVER_SLASH_EFFECT,
    CLOVER_SWORD_GRIP,
    CLOVER_SWORD_TIP,
} from "../../assets-src/creatures/clover/clover.skin"
import { apply, partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { CLOVER_DARK_CLEAVE_ORIGIN_LIFT, distancePointToSegment } from "../../src/game/creature/classes/CloverDarkCleave"
import { CAST_FRAMES } from "../../assets-src/creatures/rig/poses"
import { expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import type { RigView } from "../../scripts/creature-rig/types"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-77: Clover on the rig, measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(CLOVER_RIG, CLOVER_SKIN, CLOVER_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

const clip = (action: string) => expandClip(CLOVER_CLIPS.find((entry) => entry.action === action)!)
/** Pose name played on every tick of a clip (holds expanded). */
const ticks = (action: string) => {
    const expanded = clip(action)
    return expanded.sequence.map((index) => expanded.poses[index])
}
const effect = (pose: string, name: string) => CLOVER_POSES[pose].effects?.[name] ?? 0

describe("Clover rig clips keep clover.svg frame by frame", () => {
    it.each(SVG_SPRITESHEET_ANIMATIONS.map((animation) => [animation.key, animation] as const))("%s: same ticks as the legacy row", (key, animation) => {
        expect(clip(key).sequence).toHaveLength(animation.usedFramesPerRow)
    })

    it.each(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES))("%s lands on the legacy impact frame", (key, impact) => {
        const expanded = clip(key)
        expect(expanded.impactFrame).toBe(impact)
        // At least two ticks of anticipation before the impact, and a follow-through after it.
        expect(impact - 1).toBeGreaterThanOrEqual(2)
        expect(expanded.sequence.length).toBeGreaterThan(impact)
    })

    it("the casting clip keeps the legacy channel length: Clover plays it at his own rate, so its ticks are its time on screen", () => {
        const casting = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === "casting")!
        expect(clip("casting").sequence).toHaveLength(casting.usedFramesPerRow)
        expect(clip("casting").sequence).toHaveLength(CAST_FRAMES)
    })

    it("exports with the SVG timing reference next to clover.svg, without overflow or flight", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === "clover")!
        expect(entry.timing).toEqual(SVG_TIMING_REFERENCE)
        expect(entry.legacy).toMatchObject({ path: "spritesheets/characters/clover.svg", layout: "svg" })
        expect(entry.texturePath).toBe("spritesheets/characters/clover.png")
        expect(entry.portraitPath).toBe("portraits/clover-rig.webp")
        expect(entry.drawMargins).toBeUndefined()
        expect(entry.locomotion).toBeUndefined()
    })
})

describe("Clover wears his whole kit in every frame", () => {
    const played = [...new Set(CLOVER_CLIPS.flatMap((entry) => entry.frames.map((frame) => frame.pose)))]

    it.each(played)("%s: greatsword, head, hair, torso, both arms and trousers in every view", (pose) => {
        for (const view of VIEWS) expect(drawn(pose, view), `${pose} ${view}`).toEqual(expect.arrayContaining([...CLOVER_KIT]))
    })

    it("holds the greatsword in one hand, the same in every view", () => {
        const sword = CLOVER_SKIN.parts.filter((part) => part.id.endsWith("-sword"))
        expect(sword.map((part) => part.bone)).toEqual(VIEWS.map(() => "weapon"))
        expect(CLOVER_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe("handR")
    })
})

describe("Clover's pose effects follow clover.svg", () => {
    it.each(["attacking1", "attacking2"])("%s: the dark slash shows on the impact and fades on the follow-through only", (action) => {
        const expanded = clip(action)
        ticks(action).forEach((pose, index) => {
            const tick = index + 1
            const slash = effect(pose, CLOVER_SLASH_EFFECT)
            if (tick === expanded.impactFrame) expect(slash, `${action} tick ${tick}`).toBe(1)
            else if (tick < expanded.impactFrame! || tick > expanded.impactFrame! + 1) expect(slash, `${action} tick ${tick}`).toBe(0)
            else expect(slash, `${action} tick ${tick}`).toBeLessThan(1)
            expect(effect(pose, CLOVER_CRACK_EFFECT), `${action} tick ${tick}`).toBe(0)
        })
    })

    it("the ground crack opens only while the blade is planted in the channel, never outside it", () => {
        const sequence = ticks("casting")
        const cracked = sequence.map((pose) => effect(pose, CLOVER_CRACK_EFFECT) > 0)
        // clover.svg: raised twice, driven down, the crack on two ticks, pulled out, rest.
        expect(cracked).toEqual([false, false, false, true, true, false, false])
        for (const pose of sequence) expect(effect(pose, CLOVER_SLASH_EFFECT)).toBe(0)
        for (const action of ["idle", "walking"]) {
            for (const pose of ticks(action)) {
                expect(effect(pose, CLOVER_CRACK_EFFECT), `${action} ${pose}`).toBe(0)
                expect(effect(pose, CLOVER_SLASH_EFFECT), `${action} ${pose}`).toBe(0)
            }
        }
    })

    // Clover launches Dark Cleave as the casting starts: on its first tick, facing up or down, the blade
    // he holds crosses the point the projectile leaves from (his chest), so it never appears beside him.
    it.each(["front", "back"] as const)("%s: the first casting tick holds the blade over the Dark Cleave origin", (view) => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === "clover")!
        const origin = { x: entry.origin.x * CLOVER_RIG.frameSize, y: entry.origin.y * CLOVER_RIG.frameSize - CLOVER_DARK_CLEAVE_ORIGIN_LIFT }
        const [first] = ticks("casting")
        const matrix = partMatrix(CLOVER_RIG, solveSkeleton(CLOVER_RIG, CLOVER_POSES[first], view), view, "weapon")
        const grip = CLOVER_SWORD_GRIP[view]
        const hilt = apply(matrix, grip)
        const tip = apply(matrix, { x: grip.x + CLOVER_SWORD_TIP.x, y: grip.y + CLOVER_SWORD_TIP.y })
        // Within half the blade's width (about 4 px at the grip).
        expect(distancePointToSegment(origin, hilt, tip)).toBeLessThanOrEqual(4)
    })

    it("the crack is ground art (fx on the shadow bone) and the slash rides the strike point", () => {
        for (const view of VIEWS) {
            const crack = CLOVER_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-crack`)!
            expect(crack).toMatchObject({ bone: "shadow", layer: "fx", effect: CLOVER_CRACK_EFFECT })
            const slash = CLOVER_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-slash`)!
            expect(slash).toMatchObject({ bone: "fxHand", layer: "fx", effect: CLOVER_SLASH_EFFECT })
        }
    })
})
