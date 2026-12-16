import { describe, expect, it } from "vitest"
import { HUMANOID_FEET, HUMANOID_JOINTS, HUMANOID_RIG, HUMANOID_WING_ROOTS, armedRig, proportionedHumanoidRig, wingedRig } from "../../assets-src/creatures/rig/humanoid"
import { DEFAULT_WALK_STYLE, HUMANOID_POSES, WALK_FRAMES, layerPoses, plantFeet, walkPose } from "../../assets-src/creatures/rig/poses"
import { IAGO_POSES, IAGO_RIG, IAGO_SKIN } from "../../assets-src/creatures/iago/iago.skin"
import { ZOMBIE_POSES, ZOMBIE_RIG, ZOMBIE_SKIN } from "../../assets-src/creatures/zombie/zombie.skin"
import { DRACULA_POSES, DRACULA_RIG, DRACULA_SKIN } from "../../assets-src/creatures/dracula/dracula.skin"
import { solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { clipProblems, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { LPC_SPELLCASTER_TIMING_REFERENCE, LPC_TIMING_REFERENCE, lpcTimingReference, SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING, lpcRowCycleSeconds } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { lpcAttackRowImpactFraction } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { JADIS_SKIN, JADIS_POSES } from "../../assets-src/creatures/jadis/jadis.skin"
import { resolveBonePoses, rootContact } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { lpcSpritesheetCycleSeconds, lpcSpritesheetImpactFraction } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { svgSpritesheetCycleSeconds, svgSpritesheetImpactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-36: the humanoid rig is reused with variations (proportions, a weapon bone, movement styles)
// without changing the skeleton or the poses Dranho was exported with.

const views: RigView[] = ["front", "back", "side"]

describe("humanoid variations", () => {
    it("the default walk style is the walk Dranho was exported with", () => {
        for (let index = 0; index < WALK_FRAMES; index++) {
            expect(walkPose(index, WALK_FRAMES)).toEqual(walkPose(index, WALK_FRAMES, DEFAULT_WALK_STYLE))
            expect(HUMANOID_POSES[`walk_${index}`]).toEqual(walkPose(index, WALK_FRAMES, DEFAULT_WALK_STYLE))
        }
    })

    it("no proportion change reproduces the base joints; changes never move the ground, pelvis or torso", () => {
        expect(proportionedHumanoidRig("same", {}).joints).toEqual(HUMANOID_JOINTS)

        const variant = proportionedHumanoidRig("variant", { shoulder: 2, shoulderDrop: 1, hip: 1, headDrop: 2, headForward: -2, arm: 3 })
        expect(variant.bones).toBe(HUMANOID_RIG.bones)
        for (const view of views) {
            for (const bone of ["root", "shadow", "pelvis", "torso", "fxAura", "fxHand"]) {
                expect(variant.joints[view][bone], `${view} ${bone}`).toEqual(HUMANOID_JOINTS[view][bone])
            }
        }
        expect(variant.joints.front.upperArmL.x).toBeLessThan(HUMANOID_JOINTS.front.upperArmL.x)
        expect(variant.joints.front.upperArmR.x).toBeGreaterThan(HUMANOID_JOINTS.front.upperArmR.x)
        expect(variant.joints.side.upperArmL.x).toBe(HUMANOID_JOINTS.side.upperArmL.x)
        expect(variant.joints.front.handL.y).toBeGreaterThan(HUMANOID_JOINTS.front.handL.y)
        expect(variant.joints.side.head.x).toBeLessThan(HUMANOID_JOINTS.side.head.x)
    })

    it("an armed rig adds a weapon bone gripped in the hand and leaves the base rig untouched", () => {
        const before = JSON.stringify(HUMANOID_RIG)
        const armed = armedRig(HUMANOID_RIG, "handL")

        expect(armed.bones.map((bone) => bone.name)).toEqual([...HUMANOID_RIG.bones.map((bone) => bone.name), "weapon"])
        expect(armed.bones.at(-1)).toEqual({ name: "weapon", parent: "handL" })
        for (const view of views) expect(armed.joints[view].weapon).toEqual(HUMANOID_RIG.joints[view].handL)
        expect(JSON.stringify(HUMANOID_RIG)).toBe(before)
    })

    it("a winged rig adds two wings on the torso at the shoulder blades and leaves the base rig untouched (GRI-62)", () => {
        const before = JSON.stringify(HUMANOID_RIG)
        const winged = wingedRig(HUMANOID_RIG)

        expect(winged.bones.map((bone) => bone.name)).toEqual([...HUMANOID_RIG.bones.map((bone) => bone.name), "wingL", "wingR"])
        expect(winged.bones.slice(-2)).toEqual([
            { name: "wingL", parent: "torso" },
            { name: "wingR", parent: "torso" },
        ])
        for (const view of views) {
            expect(winged.joints[view].wingL).toEqual(HUMANOID_WING_ROOTS[view].wingL)
            expect(winged.joints[view].wingR).toEqual(HUMANOID_WING_ROOTS[view].wingR)
            for (const bone of HUMANOID_RIG.bones) expect(winged.joints[view][bone.name]).toEqual(HUMANOID_RIG.joints[view][bone.name])
        }
        expect(JSON.stringify(HUMANOID_RIG)).toBe(before)
    })

    it("the wings follow the torso: a torso lean carries their roots with it", () => {
        const rig = wingedRig(HUMANOID_RIG)
        const rest = solveSkeleton(rig, {}, "side")
        const leaning = solveSkeleton(rig, { views: { side: { torso: { rot: -20 } } } }, "side")
        expect(leaning.get("wingL")).not.toEqual(rest.get("wingL"))
        expect(leaning.get("wingR")).not.toEqual(rest.get("wingR"))
        // A bone outside the torso chain does not move.
        expect(leaning.get("thighL")).toEqual(rest.get("thighL"))
    })

    it("layering poses adds rotations and offsets, multiplies scales and lets later effects win", () => {
        const layered = layerPoses(
            { bones: { torso: { rot: 2, y: 1, sx: 2 } }, views: { side: { head: { rot: 3 } } }, effects: { glow: 0.2 } },
            { bones: { torso: { rot: 3, sx: 1.5 } }, views: { side: { head: { rot: -1, x: 2 } } }, effects: { glow: 0.7, aura: 1 } }
        )
        expect(resolveBonePoses(layered, "side").torso).toEqual({ rot: 5, x: 0, y: 1, sx: 3, sy: 1 })
        expect(resolveBonePoses(layered, "side").head).toEqual({ rot: 2, x: 2, y: 0, sx: 1, sy: 1 })
        expect(layered.effects).toEqual({ glow: 0.7, aura: 1 })
    })

    it("planted feet turn back by the leg's whole rotation in the side view", () => {
        const planted = plantFeet({ views: { side: { thighL: { rot: 20 }, shinL: { rot: -6 }, thighR: { rot: -15 } } } })
        const side = resolveBonePoses(planted, "side")
        expect(side.footL.rot).toBeCloseTo(-14, 9)
        expect(side.footR.rot).toBeCloseTo(15, 9)
    })
})

describe.each([
    ["iago", IAGO_RIG, IAGO_POSES, IAGO_SKIN],
    ["zombie", ZOMBIE_RIG, ZOMBIE_POSES, ZOMBIE_SKIN],
    ["dracula", DRACULA_RIG, DRACULA_POSES, DRACULA_SKIN],
] as const)("%s rig and clips", (_name, rig, poses, skin) => {
    it("keeps the ground contact on the standard feet pivot in every pose and direction", () => {
        for (const [poseName, pose] of Object.entries(poses)) {
            for (const direction of RIG_DIRECTIONS) {
                const contact = rootContact(rig, pose, direction)
                expect(contact.x, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.x, 6)
                expect(contact.y, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.y, 6)
            }
        }
    })

    it("binds every part to a bone of its rig and draws every part of each view", () => {
        const bones = new Set(rig.bones.map((bone) => bone.name))
        for (const part of skin.parts) expect(bones.has(part.bone), part.id).toBe(true)
        for (const view of views) {
            const declared = skin.parts.filter((part) => part.view === view).map((part) => part.id).sort()
            expect([...skin.drawOrder[view]].sort()).toEqual(declared)
        }
    })
})

describe("timing references per legacy layout", () => {
    it("preserves the default timing and requires the spellcaster's own impact and channel cadence", () => {
        expect(lpcTimingReference()).toEqual(LPC_TIMING_REFERENCE)
        const timing = LPC_SPELLCASTER_TIMING_REFERENCE
        expect(timing.cycles.casting).toBe(lpcRowCycleSeconds(LPC_SPELLCASTER_CASTING))
        for (const key of ["attacking1", "attacking2"] as const) {
            expect(timing.impactFractions[key]).toBe(lpcAttackRowImpactFraction(LPC_SPELLCASTER_ATTACK_ROWS[key]))
        }
        expect(clipProblems(JADIS_SKIN.clips, JADIS_POSES, timing)).toEqual([])
        const earlyImpact = JADIS_SKIN.clips.map((clip) => clip.action !== "attacking1" ? clip : {
            ...clip, frames: clip.frames.map((frame, index) => ({ ...frame, impact: index === 1 })),
        })
        expect(clipProblems(earlyImpact, JADIS_POSES, timing).join("\n")).toMatch(/attacking1: impact lands at/)
    })
    it("derives the LPC reference from the LPC layout the game plays", () => {
        expect(LPC_TIMING_REFERENCE.cycles.idle).toBe(lpcSpritesheetCycleSeconds("idle"))
        expect(LPC_TIMING_REFERENCE.cycles.walking).toBe(lpcSpritesheetCycleSeconds("walking"))
        expect(LPC_TIMING_REFERENCE.impactFractions.attacking1).toBe(lpcSpritesheetImpactFraction("attacking1"))
        expect(LPC_TIMING_REFERENCE.impactFractions.attacking2).toBe(lpcSpritesheetImpactFraction("attacking2"))
        // No casting row in LPC sheets: the new casting loop keeps the standard SVG cycle.
        expect(LPC_TIMING_REFERENCE.cycles.casting).toBe(svgSpritesheetCycleSeconds("casting"))
        expect(SVG_TIMING_REFERENCE.impactFractions.attacking2).toBe(svgSpritesheetImpactFraction("attacking2"))
    })

    it("validates Iago against his SVG timing and the zombie against its LPC timing", () => {
        expect(clipProblems(IAGO_SKIN.clips, IAGO_POSES, SVG_TIMING_REFERENCE)).toEqual([])
        expect(clipProblems(ZOMBIE_SKIN.clips, ZOMBIE_POSES, LPC_TIMING_REFERENCE)).toEqual([])
    })

    it("validates Dracula against the LPC timing of dracula.png, and rejects his clips against the SVG timing (GRI-62)", () => {
        expect(clipProblems(DRACULA_SKIN.clips, DRACULA_POSES, LPC_TIMING_REFERENCE)).toEqual([])
        expect(clipProblems(DRACULA_SKIN.clips, DRACULA_POSES, SVG_TIMING_REFERENCE).join("\n")).toMatch(/attacking2: impact lands at/)
    })

    it("rejects the zombie clips against the SVG timing: its second attack lands at the LPC moment", () => {
        expect(lpcSpritesheetImpactFraction("attacking2")).not.toBeCloseTo(svgSpritesheetImpactFraction("attacking2"), 6)
        expect(clipProblems(ZOMBIE_SKIN.clips, ZOMBIE_POSES, SVG_TIMING_REFERENCE).join("\n")).toMatch(/attacking2: impact lands at/)
    })
})
