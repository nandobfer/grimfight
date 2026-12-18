import { describe, expect, it } from "vitest"
import {
    NALA_ARROW_EFFECTS,
    NALA_CLIPS,
    NALA_KIT,
    NALA_LEG_BONES,
    NALA_POSES,
    NALA_RIG,
    NALA_SKIN,
    NALA_STRING_EFFECTS,
    NALA_TAIL_EFFECTS,
} from "../../assets-src/creatures/nala/nala.skin"
import { clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import type { RigView } from "../../scripts/creature-rig/types"
import { NALA_SERPENT_SPAWN_RISE } from "../../src/game/creature/classes/NalaSerpents"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-80: Nala on the rig, measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(NALA_RIG, NALA_SKIN, NALA_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

const played = [...new Set(NALA_CLIPS.flatMap((clip) => clip.frames.map((frame) => frame.pose)))]

describe("Nala rig clips keep nala.svg frame by frame", () => {
    it.each(SVG_SPRITESHEET_ANIMATIONS.map((animation) => [animation.key, animation] as const))("%s: same ticks as the legacy row", (key, animation) => {
        const clip = expandClip(NALA_CLIPS.find((entry) => entry.action === key)!)
        expect(clip.sequence).toHaveLength(animation.usedFramesPerRow)
    })

    it.each(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES))("%s lands on the legacy impact frame, after two ticks of anticipation at least", (key, impact) => {
        const clip = expandClip(NALA_CLIPS.find((entry) => entry.action === key)!)
        expect(clip.impactFrame).toBe(impact)
        expect(impact - 1).toBeGreaterThanOrEqual(2)
        // A follow-through after the impact.
        expect(clip.sequence.length).toBeGreaterThan(impact)
    })

    it("keeps the SVG loop lengths and impact moments (the exporter's own check)", () => {
        expect(clipProblems(NALA_CLIPS, NALA_POSES, SVG_TIMING_REFERENCE)).toEqual([])
    })

    it("Serpent Volley leaves from her chest on the rig: between the shoulders and the waist, in every view", () => {
        // An independent reference: the rig's own joints, against the sprite origin of the exported frame.
        const entry = CREATURE_RIGS.find((rig) => rig.name === "nala")!
        const originY = entry.origin.y * NALA_RIG.frameSize
        const spawnY = originY - NALA_SERPENT_SPAWN_RISE
        for (const view of VIEWS) {
            const joints = NALA_RIG.joints[view]
            const shoulders = Math.min(joints.upperArmL.y, joints.upperArmR.y)
            expect(spawnY, view).toBeGreaterThanOrEqual(shoulders)
            expect(spawnY, view).toBeLessThanOrEqual(joints.torso.y)
        }
    })

    it("exports with the SVG timing reference next to nala.svg, without overflow or flight", () => {
        const entry = CREATURE_RIGS.find((rig) => rig.name === "nala")!
        expect(entry.timing).toEqual(SVG_TIMING_REFERENCE)
        expect(entry.legacy).toMatchObject({ path: "spritesheets/characters/nala.svg", layout: "svg" })
        expect(entry.texturePath).toBe("spritesheets/characters/nala.png")
        expect(entry.portraitPath).toBe("portraits/nala-rig.webp")
        expect(entry.drawMargins).toBeUndefined()
        expect(entry.locomotion).toBeUndefined()
    })
})

describe("Nala wears her whole kit in every frame", () => {
    it.each(played)("%s: bow, head, ponytail, torso, hips and both hands in every view", (pose) => {
        for (const view of VIEWS) expect(drawn(pose, view), `${pose} ${view}`).toEqual(expect.arrayContaining([...NALA_KIT]))
    })

    it.each(played)("%s: exactly one serpent coil and one string state in every view", (pose) => {
        for (const view of VIEWS) {
            const parts = drawn(pose, view)
            expect(parts.filter((part) => part.startsWith("tail-")), `${pose} ${view}`).toHaveLength(1)
            expect(parts.filter((part) => part.startsWith("string-")), `${pose} ${view}`).toHaveLength(1)
        }
        const on = NALA_TAIL_EFFECTS.filter((effect) => (NALA_POSES[pose].effects?.[effect] ?? 0) > 0)
        expect(on, pose).toHaveLength(1)
    })

    it("the coil slithers: the clips play all three legacy tails", () => {
        const tails = new Set(played.flatMap((pose) => NALA_TAIL_EFFECTS.filter((effect) => (NALA_POSES[pose].effects?.[effect] ?? 0) > 0)))
        expect(tails).toEqual(new Set(NALA_TAIL_EFFECTS))
    })

    it("has no legs: no part is bound to a leg bone, and the serpent body hangs from the pelvis", () => {
        const legs = new Set<string>(NALA_LEG_BONES)
        expect(NALA_SKIN.parts.filter((part) => legs.has(part.bone))).toEqual([])
        const coils = NALA_SKIN.parts.filter((part) => part.id.includes("-tail-"))
        expect(coils.length).toBe(NALA_TAIL_EFFECTS.length * VIEWS.length)
        for (const part of [...coils, ...NALA_SKIN.parts.filter((part) => part.id.endsWith("-hips"))]) expect(part.bone, part.id).toBe("pelvis")
        for (const view of VIEWS) expect(NALA_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-shadow`)?.layer).toBe("shadow")
    })

    it("holds the bow in one hand, the same in every view", () => {
        const bow = NALA_SKIN.parts.filter((part) => part.id.endsWith("-bow"))
        expect(bow.map((part) => part.bone)).toEqual(VIEWS.map(() => "weapon"))
        expect(NALA_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe("handR")
    })
})

describe("Nala's shots read on the rig", () => {
    const attack = (action: "attacking1" | "attacking2") => {
        const clip = NALA_CLIPS.find((entry) => entry.action === action)!
        const expanded = expandClip(clip)
        return expanded.sequence.map((index) => clip.frames[index].pose)
    }
    const effect = (pose: string, name: string) => NALA_POSES[pose].effects?.[name] ?? 0

    it.each(["attacking1", "attacking2"] as const)("%s: an arrow is nocked and drawn before the impact, and the venom burst flies on the impact", (action) => {
        const ticks = attack(action)
        const impact = SVG_SPRITESHEET_IMPACT_FRAMES[action] - 1
        const before = ticks.slice(0, impact)
        expect(before.some((pose) => effect(pose, NALA_STRING_EFFECTS.full) > 0)).toBe(true)
        expect(before.some((pose) => Object.values(NALA_ARROW_EFFECTS).some((name) => effect(pose, name) > 0))).toBe(true)
        expect(effect(ticks[impact], "burst")).toBe(1)
        // The arrow has left the string on the impact.
        for (const name of Object.values(NALA_ARROW_EFFECTS)) expect(effect(ticks[impact], name)).toBe(0)
        for (const pose of before) expect(effect(pose, "burst"), pose).toBe(0)
    })

    it("the two shots are different (a charged shot and a canted shot)", () => {
        const [first, second] = [attack("attacking1"), attack("attacking2")]
        const impact = (ticks: string[], action: "attacking1" | "attacking2") => ticks[SVG_SPRITESHEET_IMPACT_FRAMES[action] - 1]
        expect(impact(first, "attacking1")).not.toBe(impact(second, "attacking2"))
    })

    it("the venom orb shows only while casting, and swells", () => {
        const casting = expandClip(NALA_CLIPS.find((entry) => entry.action === "casting")!)
        const clip = NALA_CLIPS.find((entry) => entry.action === "casting")!
        const orbs = casting.sequence.map((index) => effect(clip.frames[index].pose, "orb"))
        expect(Math.max(...orbs)).toBeGreaterThan(0)
        expect(new Set(orbs.filter((value) => value > 0)).size).toBeGreaterThan(1)
        for (const other of NALA_CLIPS.filter((entry) => entry.action !== "casting")) {
            for (const frame of other.frames) expect(effect(frame.pose, "orb"), `${other.action} ${frame.pose}`).toBe(0)
        }
    })
})
