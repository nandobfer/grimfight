import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { YUE_KIT_PARTS, YUE_POSES, YUE_RIG, YUE_SKIN, YUE_STAFF_HAND } from "../../assets-src/creatures/yue/yue.skin"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { chainRotation, STAFF_CHAINS, staffAt } from "../../assets-src/creatures/rig/staff"
import { clipCycleSeconds, clipImpactFraction, clipProblems, expandClip, LOOP_ACTIONS, RIG_ACTIONS, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { declaredIds, extractSvgContent, visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { rootContact } from "../../scripts/creature-rig/skeleton"
import type { Pose, RigView } from "../../scripts/creature-rig/types"
import { rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES, svgSpritesheetCycleSeconds, svgSpritesheetImpactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-72: Yue's rig sources, exported over yue.svg (standard SVG layout and timing).

const entry = CREATURE_RIGS.find((creature) => creature.name === "yue")!
const views: RigView[] = ["front", "back", "side"]
const defs = YUE_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), entry.skinDir, source), "utf8"))).join("\n")

describe("Yue rig sources", () => {
    it("is exported next to yue.svg, with the rig portrait the game resolves", () => {
        expect(entry.skin).toBe(YUE_SKIN)
        expect(entry.rig).toBe(YUE_RIG)
        expect(entry.poses).toBe(YUE_POSES)
        expect(entry.feet).toEqual(HUMANOID_FEET)
        expect(entry.timing).toBe(SVG_TIMING_REFERENCE)
        const paths = rigAtlasPaths({ name: "yue", kind: "character", legacy: "svg" })
        expect({ texturePath: entry.texturePath, atlasPath: entry.atlasPath, legacy: entry.legacy.path }).toEqual({
            texturePath: paths.texturePath,
            atlasPath: paths.atlasPath,
            legacy: paths.legacyPath,
        })
        expect(entry.legacy.layout).toBe("svg")
        expect(entry.portraitPath).toBe(rigPortraitPath("yue"))
        // The portrait is the first idle pose (no portrait pose of her own).
        expect(YUE_SKIN.portrait?.pose).toBeUndefined()
        expect(YUE_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose).toBe("idle_0")
    })

    it("has exactly one clip per standard action, accepted against the SVG timing", () => {
        expect(YUE_SKIN.clips.map((clip) => clip.action).sort()).toEqual([...RIG_ACTIONS].sort())
        expect(clipProblems(YUE_SKIN.clips, YUE_POSES, SVG_TIMING_REFERENCE)).toEqual([])
    })

    it("plays each attack over as many ticks as yue.svg has frames, landing on the same frame", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(YUE_SKIN.clips.find((candidate) => candidate.action === action)!)
            const svg = SVG_SPRITESHEET_ANIMATIONS.find(({ key }) => key === action)!
            expect(clip.sequence, action).toHaveLength(svg.usedFramesPerRow)
            expect(clip.impactFrame, action).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
            expect(clipImpactFraction(clip)).toBeCloseTo(svgSpritesheetImpactFraction(action), 9)
            // At least two ticks of anticipation before the impact.
            expect(clip.impactFrame! - 1).toBeGreaterThanOrEqual(2)
            // At least one tick of follow-through after the impact pose.
            expect(clip.sequence.length).toBeGreaterThan(clip.impactFrame! + 1)
        }
    })

    it("keeps the loop length of yue.svg within one tick", () => {
        for (const action of LOOP_ACTIONS) {
            const clip = expandClip(YUE_SKIN.clips.find((candidate) => candidate.action === action)!)
            expect(Math.abs(clipCycleSeconds(clip) - svgSpritesheetCycleSeconds(action))).toBeLessThanOrEqual(1 / clip.frameRate + 1e-9)
        }
    })

    it("binds every part to an existing bone, a declared art group and the draw order of its view", () => {
        const bones = new Set(YUE_RIG.bones.map((bone) => bone.name))
        const ids = declaredIds(defs)
        for (const part of YUE_SKIN.parts) {
            expect(bones.has(part.bone), `${part.id} -> ${part.bone}`).toBe(true)
            expect(ids.has(part.id), `${part.id} has art`).toBe(true)
            expect(YUE_SKIN.drawOrder[part.view], `${part.id} is drawn`).toContain(part.id)
        }
        for (const view of views) {
            for (const id of YUE_SKIN.drawOrder[view]) expect(YUE_SKIN.parts.find((part) => part.id === id)?.view, id).toBe(view)
        }
    })

    it("carries the whole kit (the staff) in every frame of every clip and view", () => {
        for (const clip of YUE_SKIN.clips) {
            for (const frame of clip.frames) {
                for (const view of views) {
                    const drawn = visibleParts(YUE_RIG, YUE_SKIN, YUE_POSES[frame.pose], view).map(({ part }) => part.id)
                    for (const id of YUE_KIT_PARTS[view]) expect(drawn, `${clip.action} ${frame.pose} ${view}`).toContain(id)
                }
            }
        }
    })

    it("holds the staff in the right hand and never moves the ground contact", () => {
        expect(YUE_STAFF_HAND).toBe("handR")
        expect(YUE_RIG.bones.find((bone) => bone.name === "weapon")?.parent).toBe(YUE_STAFF_HAND)
        for (const clip of YUE_SKIN.clips) {
            for (const frame of clip.frames) {
                for (const direction of RIG_DIRECTIONS) {
                    const contact = rootContact(YUE_RIG, YUE_POSES[frame.pose], direction)
                    expect(contact.x).toBeCloseTo(HUMANOID_FEET.x, 6)
                    expect(contact.y).toBeCloseTo(HUMANOID_FEET.y, 6)
                }
            }
        }
    })
})

describe("shared staff helper (Megumin and Yue)", () => {
    it("sets the staff at the requested screen angle whatever the arm does, for either hand", () => {
        const pose: Pose = {
            bones: { torso: { rot: 4 } },
            views: { front: { upperArmL: { rot: 40 }, lowerArmL: { rot: -12 }, upperArmR: { rot: -70 }, lowerArmR: { rot: 25 } }, side: { upperArmR: { rot: 33 } } },
        }
        const tilt = { front: 12, back: -8, side: 70 }
        for (const hand of ["handL", "handR"] as const) {
            const held = staffAt(pose, tilt, hand)
            for (const view of views) expect(chainRotation(held, view, STAFF_CHAINS[hand])).toBeCloseTo(tilt[view], 9)
        }
    })

    it("is the only staff chain: both skins import it instead of keeping a copy", () => {
        for (const skin of ["megumin/megumin.skin.ts", "yue/yue.skin.ts"]) {
            const source = readFileSync(join(process.cwd(), "assets-src/creatures", skin), "utf8")
            expect(source, skin).toContain('from "../rig/staff.ts"')
            expect(source, skin).not.toMatch(/function (staffAt|chainRotation)\b/)
        }
    })
})
