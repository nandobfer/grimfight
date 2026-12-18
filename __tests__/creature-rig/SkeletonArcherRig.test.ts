import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { ARCHER_POSES, ARCHER_RIG, ARCHER_SKIN, nockPoint } from "../../assets-src/creatures/skeleton_archer/skeleton_archer.skin"
import { SKELETON_RIG, VIEW_PREFIX } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { clipCycleSeconds, expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { lpcTimingReference } from "../../scripts/creature-rig/reference"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LPC_SHOOT_ATTACK_ROWS, lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"

it("keeps the bow in hand and pulls the string to the fingers in every view", () => {
    for (const view of ["front", "back", "side"] as const) {
        const prefix = VIEW_PREFIX[view]
        for (const clip of ARCHER_SKIN.clips) for (const frame of clip.frames) {
            const pose = ARCHER_POSES[frame.pose]
            const ids = visibleParts(ARCHER_RIG, ARCHER_SKIN, pose, view).map(({ part }) => part.id)
            const bones = solveSkeleton(ARCHER_RIG, pose, view)
            const point = (key: string) => apply(bones.get(key)!, { x: 0, y: 0 })
            expect(ids).toContain(`${prefix}-bow`)
            expect(point("weapon")).toEqual(point("handL"))
            const states = (["rest", "half", "full"] as const).filter(state => ids.includes(`${prefix}-${state}`))
            expect(states).toHaveLength(1)
            if (states[0] !== "rest") {
                const nock = nockPoint(pose, view, states[0])
                const hand = point("handR")
                // The IK solver limits the folded elbow; keep the gap below half a supersample.
                expect(Math.hypot(hand.x - nock.x, hand.y - nock.y), `${view}/${frame.pose}`).toBeLessThan(0.1)
            }
            expect(ids.includes(`${prefix}-snap`)).toBe(Boolean(frame.impact))
        }
    }
})

it("marks release on the bow itself, with no remaining drawn arrow", () => {
    for (const clip of ARCHER_SKIN.clips) {
        if (clip.action !== "attacking1" && clip.action !== "attacking2") continue
        const pose = ARCHER_POSES[clip.frames.find(frame => frame.impact)!.pose]
        for (const view of ["front", "back", "side"] as const) {
            const parts = visibleParts(ARCHER_RIG, ARCHER_SKIN, pose, view).map(({ part }) => part)
            const prefix = VIEW_PREFIX[view]
            expect(parts.find(p => p.id === `${prefix}-snap`)?.bone).toBe("weapon")
            expect(parts.some(p => p.id === `${prefix}-half` || p.id === `${prefix}-full`)).toBe(false)
        }
    }
})

it("holds full tension for the last two ticks then releases on the LPC impact", () => {
    const timing = lpcTimingReference(LPC_SHOOT_ATTACK_ROWS)
    for (const clip of ARCHER_SKIN.clips) {
        const expanded = expandClip(clip)
        if (clip.action === "attacking1" || clip.action === "attacking2") {
            const row = LPC_SHOOT_ATTACK_ROWS[clip.action]
            const ticks = expanded.sequence.map(i => ARCHER_POSES[expanded.poses[i]].effects)
            expect(ticks).toHaveLength(row.usedFramesPerRow)
            expect(clip.frameRate).toBe(lpcSpritesheetFrameRate(row.usedFramesPerRow))
            expect(expanded.impactFrame).toBe(row.impactFrame)
            expect(ticks.slice(row.impactFrame - 3, row.impactFrame - 1).map(fx => fx?.full)).toEqual([1, 1])
            expect(ticks.flatMap((fx, i) => fx?.snap ? [i + 1] : [])).toEqual([row.impactFrame])
            expect(ticks.slice(row.impactFrame - 1).every(fx => fx?.rest === 1)).toBe(true)
        } else expect(clipCycleSeconds(expanded)).toBe(timing.cycles[clip.action])
    }
})

it("keeps every opaque pixel within the original frame and above the feet, under budget", async () => {
    const paths = rigAtlasPaths({ name: ARCHER_SKIN.name, kind: "monster", legacy: "lpc" })
    const png = `public/assets/${paths.texturePath}`
    const json = `public/assets/${paths.atlasPath}`
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const [key, { frame, spriteSourceSize: offset, sourceSize }] of Object.entries(atlas.frames)) {
        expect(sourceSize).toEqual({ w: SKELETON_RIG.frameSize, h: SKELETON_RIG.frameSize })
        let clearance = Infinity, bottom = -1
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
            clearance = Math.min(clearance, offset.x + x, offset.y + y, sourceSize.w - 1 - offset.x - x)
            bottom = Math.max(bottom, offset.y + y)
        }
        expect(clearance, key).toBeGreaterThan(0)
        expect(bottom, key).toBeGreaterThan(0)
        expect(bottom, key).toBeLessThanOrEqual(atlas.meta.feet.y)
    }
})
