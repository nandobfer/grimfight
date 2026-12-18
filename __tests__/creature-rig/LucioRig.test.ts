import { impactFraction } from "../support/rigClips"
import { standardImpacts, standardClips } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { LUCIO_KIT_PARTS, LUCIO_MAGIC_EFFECTS, LUCIO_POSES, LUCIO_PROPORTIONS, LUCIO_RIG, LUCIO_SKIN, LUCIO_STAFF_HAND } from "../../assets-src/creatures/lucio/lucio.skin"
import { HUMANOID_FEET, proportionedHumanoidRig, armedRig } from "../../assets-src/creatures/rig/humanoid"
import { chainRotation, STAFF_CHAINS } from "../../assets-src/creatures/rig/staff"
import { clipCycleSeconds, clipImpactFraction, clipProblems, expandClip, LOOP_ACTIONS, RIG_ACTIONS, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { declaredIds, extractSvgContent, visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS, RIG_SUPERSAMPLE } from "../../scripts/creature-rig/creatures"
import { opaqueCorners, PORTRAIT_SIZE, renderRigPortrait, silhouetteTop } from "../../scripts/creature-rig/portrait"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"


const entry = CREATURE_RIGS.find((creature) => creature.name === "lucio")!
const views: RigView[] = ["front", "back", "side"]
const defs = LUCIO_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")
const referenceFrames = (action: string) => standardClips.find(({ key }) => key === action)!.frameCount
const clipOf = (action: string) => LUCIO_SKIN.clips.find((clip) => clip.action === action)!
const litMagic = (pose: string) => LUCIO_MAGIC_EFFECTS.filter((effect) => (LUCIO_POSES[pose].effects?.[effect] ?? 0) > 0)

describe("Lucio rig sources", () => {
    it("is exported next to lucio.svg, with the rig portrait the game resolves", () => {
        expect(entry.skin).toBe(LUCIO_SKIN)
        expect(entry.rig).toBe(LUCIO_RIG)
        expect(entry.poses).toBe(LUCIO_POSES)
        expect(entry.feet).toEqual(HUMANOID_FEET)
        expect(entry.timing).toBe(RIG_TIMING.standard)
        const paths = creatureRig("lucio")
        expect({ texturePath: entry.texturePath, atlasPath: entry.atlasPath }).toEqual({
            texturePath: paths.texturePath,
            atlasPath: paths.atlasPath,
        })
        expect(entry.portraitPath).toBe(`portraits/${"lucio"}-rig.webp`)
        expect(entry.drawMargins).toBeUndefined()
    })

    it("frames the complete hood, shoulders and chest in the front idle portrait", async () => {
        expect(LUCIO_SKIN.portrait?.pose).toBeUndefined()
        const crop = LUCIO_SKIN.portrait!.crop!
        const joints = LUCIO_RIG.joints.front
        // Below the shoulders, past the middle of the chest (halfway from the shoulders to the pelvis).
        expect(crop.y + crop.size).toBeGreaterThanOrEqual((joints.upperArmL.y + joints.pelvis.y) / 2)
        const { pixels, pose } = await renderRigPortrait(LUCIO_RIG, LUCIO_SKIN, defs, LUCIO_POSES, RIG_SUPERSAMPLE)
        expect(pose).toBe("idle_0")
        expect(silhouetteTop(pixels, PORTRAIT_SIZE, PORTRAIT_SIZE, 1)).toBeGreaterThan(0)
        expect(opaqueCorners(pixels, PORTRAIT_SIZE)).toEqual([])
        expect(crop.x + crop.size / 2).toBeCloseTo(joints.head.x, 0)
    })

    it("builds his gaunt figure through proportionedHumanoidRig, with the staff in the right hand", () => {
        expect(LUCIO_RIG).toEqual(armedRig(proportionedHumanoidRig("humanoid-lucio", LUCIO_PROPORTIONS), "handR"))
        expect(LUCIO_STAFF_HAND).toBe("handR")
        expect(LUCIO_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe(LUCIO_STAFF_HAND)
    })

    it("has exactly one clip per standard action, accepted against the SVG timing", () => {
        expect(LUCIO_SKIN.clips.map((clip) => clip.action).sort()).toEqual([...RIG_ACTIONS].sort())
        expect(clipProblems(LUCIO_SKIN.clips, LUCIO_POSES, RIG_TIMING.standard)).toEqual([])
    })

    it("plays each attack over as many ticks as lucio.svg has frames, landing on the same frame", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(clipOf(action))
            expect(clip.sequence, action).toHaveLength(referenceFrames(action))
            expect(clip.impactFrame, action).toBe(standardImpacts[action])
            expect(clipImpactFraction(clip)).toBeCloseTo(RIG_TIMING.standard.impactFractions[action], 9)
            // At least two ticks of anticipation before the impact, and a follow-through after it.
            expect(clip.impactFrame! - 1).toBeGreaterThanOrEqual(2)
            expect(clip.sequence.length).toBeGreaterThan(clip.impactFrame! + 1)
        }
    })

    it("has the frame count of lucio.svg's casting, one pose per frame: the class plays it at its own rate", () => {
        const casting = clipOf("casting")
        expect(casting.frames.every((frame) => (frame.hold ?? 1) === 1)).toBe(true)
        expect(expandClip(casting).sequence).toHaveLength(referenceFrames("casting"))
    })

    it("keeps the loop length of lucio.svg within one tick", () => {
        for (const action of LOOP_ACTIONS) {
            const clip = expandClip(clipOf(action))
            expect(Math.abs(clipCycleSeconds(clip) - RIG_TIMING.standard.cycles[action])).toBeLessThanOrEqual(1 / clip.frameRate + 1e-9)
        }
    })

    it("binds every part to an existing bone, a declared art group and the draw order of its view", () => {
        const bones = new Set(LUCIO_RIG.bones.map((bone) => bone.name))
        const ids = declaredIds(defs)
        for (const part of LUCIO_SKIN.parts) {
            expect(bones.has(part.bone), `${part.id} -> ${part.bone}`).toBe(true)
            expect(ids.has(part.id), `${part.id} has art`).toBe(true)
            expect(LUCIO_SKIN.drawOrder[part.view], `${part.id} is drawn`).toContain(part.id)
        }
        for (const view of views) {
            for (const id of LUCIO_SKIN.drawOrder[view]) expect(LUCIO_SKIN.parts.find((part) => part.id === id)?.view, id).toBe(view)
        }
    })

    it("carries the whole kit (the staff) in every frame of every clip and view", () => {
        for (const clip of LUCIO_SKIN.clips) {
            for (const frame of clip.frames) {
                for (const view of views) {
                    const drawn = visibleParts(LUCIO_RIG, LUCIO_SKIN, LUCIO_POSES[frame.pose], view).map(({ part }) => part.id)
                    for (const id of LUCIO_KIT_PARTS[view]) expect(drawn, `${clip.action} ${frame.pose} ${view}`).toContain(id)
                }
            }
        }
    })

    it("lights the magic only while attacking or casting, one step at a time, at its peak on each impact", () => {
        for (const action of ["idle", "walking"] as const) {
            for (const frame of clipOf(action).frames) expect(litMagic(frame.pose), `${action} ${frame.pose}`).toEqual([])
        }
        for (const action of ["attacking1", "attacking2", "casting"] as const) {
            const lit = clipOf(action).frames.map((frame) => litMagic(frame.pose))
            for (const steps of lit) expect(steps.length).toBeLessThanOrEqual(1)
            expect(lit.some((steps) => steps.length === 1), action).toBe(true)
            // The atlas shares the first and last frame of each action with the resting pose.
            expect(lit[0]).toEqual([])
            expect(lit[lit.length - 1]).toEqual([])
        }
        for (const action of ["attacking1", "attacking2"] as const) {
            const impact = clipOf(action).frames.find((frame) => frame.impact)!
            expect(litMagic(impact.pose)).toEqual([LUCIO_MAGIC_EFFECTS[LUCIO_MAGIC_EFFECTS.length - 1]])
        }
        const peak = LUCIO_MAGIC_EFFECTS.length
        const steps = clipOf("casting").frames.map((frame) => LUCIO_MAGIC_EFFECTS.indexOf(litMagic(frame.pose)[0] ?? ("" as never)) + 1)
        const top = steps.indexOf(peak)
        expect(top).toBeGreaterThan(0)
        for (let index = 1; index <= top; index++) expect(steps[index]).toBeGreaterThanOrEqual(steps[index - 1])
        for (let index = top + 1; index < steps.length; index++) expect(steps[index]).toBeLessThanOrEqual(steps[index - 1])
    })

    it("keeps the staff at its screen angle and never moves the ground contact", () => {
        for (const clip of LUCIO_SKIN.clips) {
            for (const frame of clip.frames) {
                const pose = LUCIO_POSES[frame.pose]
                for (const view of views) expect(Number.isFinite(chainRotation(pose, view, STAFF_CHAINS[LUCIO_STAFF_HAND]))).toBe(true)
                for (const direction of RIG_DIRECTIONS) {
                    const contact = rootContact(LUCIO_RIG, pose, direction)
                    expect(contact.x).toBeCloseTo(HUMANOID_FEET.x, 6)
                    expect(contact.y).toBeCloseTo(HUMANOID_FEET.y, 6)
                }
            }
        }
    })

    it("imports the shared staff helper instead of keeping a copy", () => {
        const source = readFileSync(join(process.cwd(), "assets-src/creatures/lucio/lucio.skin.ts"), "utf8")
        expect(source).toContain('from "../rig/staff.ts"')
        expect(source).not.toMatch(/function (staffAt|chainRotation)\b/)
    })

    it("draws a stern skull: no white highlight in the eyes and no curved mouth (Face and maturity)", () => {
        for (const view of ["front", "side"] as const) {
            const skull = defs.slice(defs.indexOf(`<g id="${view === "front" ? "f" : "s"}-skull">`))
            const group = skull.slice(0, skull.indexOf("</g>"))
            expect(group, view).not.toMatch(/fill="#(?:fff|ffffff)"/i)
            expect(group, view).toContain('fill="#66ff99"')
        }
    })
})
