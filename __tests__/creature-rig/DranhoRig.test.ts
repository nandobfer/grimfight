import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { DRANHO_SKIN } from "../../assets-src/creatures/dranho/dranho.skin"
import { HUMANOID_FEET, HUMANOID_RIG } from "../../assets-src/creatures/rig/humanoid"
import { HUMANOID_POSES } from "../../assets-src/creatures/rig/poses"
import { clipCycleSeconds, clipImpactFraction, clipProblems, expandClip, LOOP_ACTIONS, RIG_ACTIONS, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { composeFrameSvg, declaredIds, extractSvgContent } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { svgSpritesheetCycleSeconds, svgSpritesheetImpactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"

const entry = CREATURE_RIGS.find((creature) => creature.name === "dranho")!
const views: RigView[] = ["front", "back", "side"]
const defs = DRANHO_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")

describe("Dranho rig sources", () => {
    it("is exported by the creature atlas pipeline with the humanoid rig", () => {
        expect(entry.skin).toBe(DRANHO_SKIN)
        expect(entry.rig).toBe(HUMANOID_RIG)
        expect(entry.feet).toEqual(HUMANOID_FEET)
    })

    it("has exactly one clip per standard action, played in every direction", () => {
        expect(DRANHO_SKIN.clips.map((clip) => clip.action).sort()).toEqual([...RIG_ACTIONS].sort())
        expect(RIG_DIRECTIONS).toEqual(expect.arrayContaining(["up", "left", "down", "right"]))
        expect(clipProblems(DRANHO_SKIN.clips, HUMANOID_POSES, SVG_TIMING_REFERENCE)).toEqual([])
    })

    it("lands both attacks at the same moment as the current SVG visual", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(DRANHO_SKIN.clips.find((entry) => entry.action === action)!)
            expect(clipImpactFraction(clip)).toBeCloseTo(svgSpritesheetImpactFraction(action), 9)
        }
    })

    it("keeps the loop length of the current SVG visual within one tick", () => {
        for (const action of LOOP_ACTIONS) {
            const clip = expandClip(DRANHO_SKIN.clips.find((entry) => entry.action === action)!)
            expect(Math.abs(clipCycleSeconds(clip) - svgSpritesheetCycleSeconds(action))).toBeLessThanOrEqual(1 / clip.frameRate + 1e-9)
        }
    })

    it("binds every part to an existing bone, a declared art group and the draw order of its view", () => {
        const bones = new Set(HUMANOID_RIG.bones.map((bone) => bone.name))
        const ids = declaredIds(defs)

        for (const part of DRANHO_SKIN.parts) {
            expect(bones.has(part.bone), `${part.id} -> ${part.bone}`).toBe(true)
            expect(ids.has(part.id), `${part.id} has art`).toBe(true)
            expect(DRANHO_SKIN.drawOrder[part.view], `${part.id} is drawn`).toContain(part.id)
        }
        for (const view of views) {
            for (const id of DRANHO_SKIN.drawOrder[view]) {
                expect(DRANHO_SKIN.parts.find((part) => part.id === id)?.view, id).toBe(view)
            }
        }
    })

    it("draws the far arm behind the robe in profile and effects ahead of the body only where they are closer to the camera", () => {
        const side = DRANHO_SKIN.drawOrder.side
        expect(side.indexOf("s-upperarm-r")).toBeLessThan(side.indexOf("s-torso"))
        expect(side.indexOf("s-upperarm-l")).toBeGreaterThan(side.indexOf("s-torso"))
        expect(DRANHO_SKIN.drawOrder.front.indexOf("f-orb")).toBeGreaterThan(DRANHO_SKIN.drawOrder.front.indexOf("f-torso"))
        expect(DRANHO_SKIN.drawOrder.back.indexOf("b-orb")).toBeLessThan(DRANHO_SKIN.drawOrder.back.indexOf("b-torso"))
    })

    it("never moves the ground contact (feet pivot) in any pose or direction", () => {
        for (const clip of DRANHO_SKIN.clips) {
            for (const frame of clip.frames) {
                for (const direction of RIG_DIRECTIONS) {
                    const contact = rootContact(HUMANOID_RIG, HUMANOID_POSES[frame.pose], direction)
                    expect(contact.x).toBeCloseTo(HUMANOID_FEET.x, 6)
                    expect(contact.y).toBeCloseTo(HUMANOID_FEET.y, 6)
                }
            }
        }
    })

    it("composes every pose in every view, keeping effects and shadow out of the silhouette layer", () => {
        const nonBody = new Set(DRANHO_SKIN.parts.filter((part) => part.layer !== "body").map((part) => part.id))
        for (const poseName of Object.keys(HUMANOID_POSES)) {
            for (const view of views) {
                const body = composeFrameSvg(HUMANOID_RIG, DRANHO_SKIN, defs, HUMANOID_POSES[poseName], view, { renderSize: 64, layers: "body" })
                const used = [...body.split("</defs>")[1].matchAll(/<use href="#([^"]+)"/g)].map((match) => match[1])
                expect(used.length).toBeGreaterThan(0)
                expect(used.filter((id) => nonBody.has(id))).toEqual([])
            }
        }
    })
})
