import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { PYROMANCER_POSES as poses, PYROMANCER_SKIN as skin } from "../../assets-src/creatures/skeleton_pyromancer/skeleton_pyromancer.skin"
import { SKELETON_RIG, VIEW_PREFIX } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { clipCycleSeconds, clipImpactFraction, expandClip } from "../../scripts/creature-rig/clips"
import { partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { lpcTimingReference } from "../../scripts/creature-rig/reference"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { LPC_SPELLCASTER_ATTACK_ROWS } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"

const paths = rigAtlasPaths({ name: skin.name, kind: "monster", legacy: "lpc" })
const png = `public/assets/${paths.texturePath}`
const json = `public/assets/${paths.atlasPath}`
const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))
const timing = lpcTimingReference(LPC_SPELLCASTER_ATTACK_ROWS)

it("keeps the LPC kit on each bone, including incomplete legacy idle views", () => {
    for (const view of ["front", "back", "side"] as const) {
        const kit = ["head", "horns", "mantle", "robe", "boot-l", "boot-r", "sleeve-l", "sleeve-r", "cuff-l", "cuff-r"]
        for (const clip of skin.clips) {
            let tick = 0
            for (const frame of clip.frames) {
                const pose = poses[frame.pose]
                const ids = visibleParts(SKELETON_RIG, skin, pose, view).map(({ part }) => part.id)
                expect(ids, `${view}/${frame.pose}`).toEqual(expect.arrayContaining(kit.map(slot => `${VIEW_PREFIX[view]}-${slot}`)))
                expect(ids.includes(`${VIEW_PREFIX[view]}-burst`)).toBe(Boolean(frame.impact))
                const flames = ids.filter(id => /-[lr]-[abc]$/.test(id)).sort()
                const phase = "abc"[tick % 3]
                expect(flames).toEqual(pose.effects?.fire ? ["l", "r"].map(hand => `${VIEW_PREFIX[view]}-${hand}-${phase}`) : [])
                tick += frame.hold ?? 1
            }
        }
    }
})

it("keeps the spellcast duration and release with room for follow-through", () => {
    expect(atlas.meta.legacy.attacks).toEqual(LPC_SPELLCASTER_ATTACK_ROWS)
    expect(atlas.meta.legacy.casting).toBeUndefined()
    for (const clip of skin.clips) {
        const expanded = expandClip(clip)
        const action = clip.action
        if (action === "attacking1" || action === "attacking2") {
            const row = LPC_SPELLCASTER_ATTACK_ROWS[action]
            expect(clipCycleSeconds(expanded)).toBe(row.usedFramesPerRow / lpcSpritesheetFrameRate(row.usedFramesPerRow))
            expect(clipImpactFraction(expanded)).toBe(timing.impactFractions[action])
            expect(expanded.impactFrame).toBeLessThan(expanded.sequence.length)
            const charged = expanded.sequence.slice(0, expanded.impactFrame! - 1).filter(i => poses[expanded.poses[i]].effects?.fire === 1)
            expect(charged.length).toBeGreaterThanOrEqual(2)
        } else expect(clipCycleSeconds(expanded)).toBe(timing.cycles[action])
    }
})

it("keeps both soles level throughout each planted gesture", () => {
    for (const clip of skin.clips.filter(c => c.action.startsWith("attacking"))) {
        for (const frame of clip.frames) {
            const world = solveSkeleton(SKELETON_RIG, poses[frame.pose], "side")
            for (const foot of ["footL", "footR"]) {
                const [, tilt] = partMatrix(SKELETON_RIG, world, "side", foot)
                expect(tilt, frame.pose).toBeCloseTo(0)
            }
        }
    }
})

it("centers the discharge on the Fireball spawn only at impact, in every direction", async () => {
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const { origin, frameSize } = atlas.meta
    for (const action of ["attacking1", "attacking2"] as const) {
        for (const direction of ["up", "left", "down", "right"]) {
            const clip = `${action}_${direction}`
            const bright = atlas.animations[clip].map(key => {
                const { frame, spriteSourceSize } = atlas.frames[key]
                const x = frame.x + origin.x * frameSize.w - spriteSourceSize.x
                const y = frame.y + origin.y * frameSize.h - spriteSourceSize.y
                const offset = (y * info.width + x) * 4
                return data.subarray(offset, offset + 4).every((channel: number) => channel >= 245)
            })
            const release = 1 + timing.impactFractions[action] * bright.length
            expect(bright.map((on, i) => on ? i + 1 : 0).filter(Boolean), clip).toEqual([release])
        }
    }
})

it("fits the original logical frame, feet and download budget after packing", async () => {
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const [name, { frame, spriteSourceSize: offset, sourceSize }] of Object.entries(atlas.frames)) {
        expect(sourceSize).toEqual({ w: SKELETON_RIG.frameSize, h: SKELETON_RIG.frameSize })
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
