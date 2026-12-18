import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { NECROMANCER_POSES, NECROMANCER_SKIN } from "../../assets-src/creatures/skeleton_necromancer/skeleton_necromancer.skin"
import { SKELETON_RIG, VIEW_PREFIX } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { clipCycleSeconds, expandClip } from "../../scripts/creature-rig/clips"
import { lpcTimingReference } from "../../scripts/creature-rig/reference"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { LPC_SPELLCASTER_ATTACK_ROWS } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"

const paths = rigAtlasPaths({ name: NECROMANCER_SKIN.name, kind: "monster", legacy: "lpc" })
const png = `public/assets/${paths.texturePath}`
const json = `public/assets/${paths.atlasPath}`
const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))
const timing = lpcTimingReference(LPC_SPELLCASTER_ATTACK_ROWS)

it("keeps the LPC kit on each bone, including incomplete legacy idle views", () => {
    for (const view of ["front", "back", "side"] as const) {
        const kit = ["hood", "mantle", "robe", "boot-l", "boot-r", "sleeve-l", "sleeve-r", "cuff-l", "cuff-r"]
        for (const clip of NECROMANCER_SKIN.clips) {
            for (const frame of clip.frames) {
                const pose = NECROMANCER_POSES[frame.pose]
                const ids = visibleParts(SKELETON_RIG, NECROMANCER_SKIN, pose, view).map(({ part }) => part.id)
                expect(ids, `${view}/${frame.pose}`).toEqual(expect.arrayContaining(kit.map(slot => `${VIEW_PREFIX[view]}-${slot}`)))
                expect(ids.includes(`${VIEW_PREFIX[view]}-burst`)).toBe(Boolean(frame.impact) || frame.pose === "recoil")
            }
        }
    }
})

it("keeps both six-tick spellcast releases and the family loop cycles", () => {
    expect(atlas.meta.legacy.attacks).toEqual(LPC_SPELLCASTER_ATTACK_ROWS)
    expect(atlas.meta.legacy.casting).toBeUndefined()
    for (const clip of NECROMANCER_SKIN.clips) {
        const expanded = expandClip(clip)
        const action = clip.action
        if (action === "attacking1" || action === "attacking2") {
            const row = LPC_SPELLCASTER_ATTACK_ROWS[action]
            expect(expanded.sequence).toHaveLength(row.usedFramesPerRow)
            expect(clip.frameRate).toBe(lpcSpritesheetFrameRate(row.usedFramesPerRow))
            expect(expanded.impactFrame).toBe(row.impactFrame)
            const charged = expanded.sequence.slice(0, row.impactFrame - 1).filter(i => NECROMANCER_POSES[expanded.poses[i]].effects?.soulL === 1)
            expect(charged.length).toBeGreaterThanOrEqual(2)
        } else expect(clipCycleSeconds(expanded)).toBe(timing.cycles[action])
    }
})

it("centers the white discharge on the Deathbolt spawn pixel only at impact, in every direction", async () => {
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const { origin, frameSize } = atlas.meta
    for (const action of ["attacking1", "attacking2"] as const) {
        for (const direction of ["up", "left", "down", "right"]) {
            const clip = `${action}_${direction}`
            const intensity = atlas.animations[clip].map(key => {
                const { frame, spriteSourceSize } = atlas.frames[key]
                const x = frame.x + origin.x * frameSize.w - spriteSourceSize.x
                const y = frame.y + origin.y * frameSize.h - spriteSourceSize.y
                const offset = (y * info.width + x) * 4
                return Math.min(...data.subarray(offset, offset + 4))
            })
            expect(intensity.map((value, i) => value >= 245 ? i + 1 : 0).filter(Boolean), clip).toEqual([LPC_SPELLCASTER_ATTACK_ROWS[action].impactFrame])
            // Last → first → second: a dimmer afterglow, then the robe is visible again.
            expect(intensity[0], clip).toBeGreaterThan(intensity[1])
            expect(intensity[0], clip).toBeLessThan(intensity.at(-1)!)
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
