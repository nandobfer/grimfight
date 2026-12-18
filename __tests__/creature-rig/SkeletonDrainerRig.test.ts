import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { DRAINER_POSES, DRAINER_SKIN } from "../../assets-src/creatures/skeleton_drainer/skeleton_drainer.skin"
import { SKELETON_RIG, VIEW_PREFIX } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { clipCycleSeconds, expandClip } from "../../scripts/creature-rig/clips"
import { lpcTimingReference } from "../../scripts/creature-rig/reference"
import { OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { LPC_SPELLCASTER_ATTACK_ROWS } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"

const paths = rigAtlasPaths({ name: DRAINER_SKIN.name, kind: "monster", legacy: "lpc" })
const png = `public/assets/${paths.texturePath}`
const json = `public/assets/${paths.atlasPath}`
const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))

it("preserves the one spellcast row, its two charged releases and the family loop durations", () => {
    const timing = lpcTimingReference(LPC_SPELLCASTER_ATTACK_ROWS)
    expect(atlas.meta.legacy.attacks).toEqual(LPC_SPELLCASTER_ATTACK_ROWS)
    expect(atlas.meta.legacy.casting).toBeUndefined()
    const charges = []
    for (const clip of DRAINER_SKIN.clips) {
        const expanded = expandClip(clip)
        const action = clip.action
        if (action === "attacking1" || action === "attacking2") {
            const row = LPC_SPELLCASTER_ATTACK_ROWS[action]
            expect(expanded.sequence).toHaveLength(row.usedFramesPerRow)
            expect(clip.frameRate).toBe(lpcSpritesheetFrameRate(row.usedFramesPerRow))
            expect(expanded.impactFrame).toBe(row.impactFrame)
            const windup = expanded.sequence.slice(0, row.impactFrame - 1).map(i => DRAINER_POSES[expanded.poses[i]])
            const release = DRAINER_POSES[expanded.poses[expanded.sequence[row.impactFrame - 1]]]
            expect(windup[1]).toBe(DRAINER_POSES.idle_0)
            for (const view of ["front", "back", "side"] as const) {
                const arm = (pose: typeof release) => pose.views?.[view]?.upperArmL?.rot ?? 0
                expect(arm(windup[0])).toBeLessThan(arm(release))
                expect(arm(windup[0])).toBeGreaterThan(arm(windup[1]))
            }
            const charged = windup.filter(pose => pose.effects?.leftSoul === 1)
            expect(charged.length).toBeGreaterThanOrEqual(2)
            charges.push(charged[0].views)
        } else expect(clipCycleSeconds(expanded)).toBe(timing.cycles[action])
    }
    expect(charges[0]).not.toEqual(charges[1])
})

it("wears the full hood and mantle and channels through both palms, with the bolt only on impact", () => {
    for (const view of ["front", "back", "side"] as const) {
        for (const clip of DRAINER_SKIN.clips) for (const frame of clip.frames) {
            const ids = visibleParts(SKELETON_RIG, DRAINER_SKIN, DRAINER_POSES[frame.pose], view).map(({ part }) => part.id)
            const kit = ["hood", "mantle", "hem", "cloth-foot-l", "cloth-foot-r"]
            if (clip.action === "casting") kit.push("soul-l", "soul-r")
            expect(ids, `${view}/${frame.pose}`).toEqual(expect.arrayContaining(kit.map(slot => `${VIEW_PREFIX[view]}-${slot}`)))
            expect(ids.includes(`${VIEW_PREFIX[view]}-bolt`)).toBe(Boolean(frame.impact))
        }
    }
})

it("keeps opaque pixels inside the logical frame and on or above the feet in every packed pose", async () => {
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (const [name, { frame, spriteSourceSize: offset, sourceSize }] of Object.entries(atlas.frames)) {
        let bottom = -1, margin = sourceSize.w
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < OPAQUE_ALPHA) continue
            margin = Math.min(margin, offset.x + x, sourceSize.w - 1 - offset.x - x, offset.y + y)
            bottom = Math.max(bottom, offset.y + y)
        }
        expect(margin, name).toBeGreaterThan(0)
        expect(bottom, name).toBeGreaterThan(0)
        expect(bottom, name).toBeLessThanOrEqual(atlas.meta.feet.y)
    }
})
