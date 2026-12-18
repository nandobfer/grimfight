import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { ARMORED_POSES, ARMORED_RIG, ARMORED_SKIN } from "../../assets-src/creatures/armored_skeleton/armored_skeleton.skin"
import { VIEW_PREFIX } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { matrixAngle } from "../../assets-src/creatures/rig/bowHold"
import { clipCycleSeconds, expandClip } from "../../scripts/creature-rig/clips"
import { LPC_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { LPC_SPRITESHEET_IMPACT_FRAMES, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"

it("keeps the walking kit on every pose, and strikes only at impact", () => {
    for (const view of ["front", "back", "side"] as const) {
        for (const clip of ARMORED_SKIN.clips) {
            for (const frame of clip.frames) {
                const parts = visibleParts(ARMORED_RIG, ARMORED_SKIN, ARMORED_POSES[frame.pose], view)
                const ids = parts.map(({ part }) => part.id)
                const kit = ["head", "plate", "shoulder", "guard-l", "guard-r", "shield", "sword"]
                expect(ids, `${view}/${frame.pose}`).toEqual(expect.arrayContaining(kit.map(slot => `${VIEW_PREFIX[view]}-${slot}`)))
                const flashes = parts.filter(({ part }) => part.layer === "fx" && part.bone === "weapon")
                expect(flashes.map(({ part }) => part.effect)).toEqual(frame.impact ? [clip.action === "attacking1" ? "thrust" : "cut"] : [])
            }
        }
    }
})

it("keeps the family cycles, anticipation, LPC impacts and follow-through", () => {
    for (const clip of ARMORED_SKIN.clips) {
        const expanded = expandClip(clip)
        const action = clip.action
        if (action === "attacking1" || action === "attacking2") {
            const impact = LPC_SPRITESHEET_IMPACT_FRAMES[action]
            expect(expanded.sequence).toHaveLength(lpcSpritesheetAnimation(action).usedFramesPerRow)
            expect(expanded.impactFrame).toBe(impact)
            const poses = expanded.sequence.map(i => ARMORED_POSES[expanded.poses[i]])
            expect(poses.slice(1, impact - 1).filter(pose => pose !== poses[0]).length).toBeGreaterThanOrEqual(2)
            expect(poses.at(-1)).not.toEqual(poses[impact - 1])
            if (action === "attacking2") {
                for (const view of ["front", "back", "side"] as const) {
                    const angles = poses.map(pose => matrixAngle(solveSkeleton(ARMORED_RIG, pose, view).get("weapon")!))
                    const turn = (tick: number) => (angles[tick] - angles[tick - 1] + 540) % 360 - 180
                    // Continue the swing past contact, without snapping back to either idle guard.
                    expect(turn(impact) * turn(impact - 1), view).toBeGreaterThan(0)
                    for (const idle of [ARMORED_POSES.idle_0, ARMORED_POSES.idle_1]) {
                        expect(angles[impact]).not.toBeCloseTo(matrixAngle(solveSkeleton(ARMORED_RIG, idle, view).get("weapon")!))
                    }
                }
            }
        } else expect(clipCycleSeconds(expanded)).toBe(LPC_TIMING_REFERENCE.cycles[action])
    }
})

it("keeps the complete figure inside the logical frame, above the feet and under budget", async () => {
    const paths = rigAtlasPaths({ name: ARMORED_SKIN.name, kind: "monster", legacy: "lpc" })
    const png = `public/assets/${paths.texturePath}`
    const json = `public/assets/${paths.atlasPath}`
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const [name, { frame, spriteSourceSize: offset, sourceSize }] of Object.entries(atlas.frames)) {
        expect(sourceSize).toEqual({ w: ARMORED_RIG.frameSize, h: ARMORED_RIG.frameSize })
        let left = sourceSize.w, top = sourceSize.h, right = -1, bottom = -1
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
            left = Math.min(left, offset.x + x)
            right = Math.max(right, offset.x + x)
            top = Math.min(top, offset.y + y)
            bottom = Math.max(bottom, offset.y + y)
        }
        expect(left, name).toBeGreaterThan(0)
        expect(top, name).toBeGreaterThan(0)
        expect(right, name).toBeLessThan(sourceSize.w - 1)
        expect(bottom, name).toBeGreaterThan(0)
        expect(bottom, name).toBeLessThanOrEqual(atlas.meta.feet.y)
    }
})
