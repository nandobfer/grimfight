import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { SLIME_SKIN, SLIME_POSES, SLIME_FEET } from "../../assets-src/creatures/slime/slime.skin"
import type { CreatureAtlasJson } from "../../scripts/creature-rig/atlasJson"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { slimeProceduralVisual } from "../../src/game/creature/visual/SlimeProceduralVisual"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { GROUND_TOLERANCE, OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { PROCEDURAL_ATLAS_BUDGET_BYTES } from "../../scripts/creature-rig/reference"

const paths = rigAtlasPaths({ name: "slime", kind: "monster", legacy: "procedural" })
const json = `public/assets/${paths.atlasPath}`
const png = `public/assets/${paths.texturePath}`
const atlas: CreatureAtlasJson = JSON.parse(readFileSync(json, "utf8"))
const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true })

function bounds(name: string) {
    const { frame, spriteSourceSize: trim } = atlas.frames[name]
    let left = 64, right = 0, top = 64, bottom = 0
    for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
        const alpha = data[((frame.y + y) * info.width + frame.x + x) * 4 + 3]
        if (!alpha) continue
        left = Math.min(left, trim.x + x)
        right = Math.max(right, trim.x + x)
        top = Math.min(top, trim.y + y)
        if (alpha >= OPAQUE_ALPHA) bottom = Math.max(bottom, trim.y + y)
    }
    return { left, right, top, bottom }
}

describe("gelatinous Slime", () => {
    it("matches all clips and impacts of the procedural adapter", () => {
        const anims = new FakeAnimationManager()
        const impacts = new Map<string, number>()
        slimeProceduralVisual().createAnimations({ scene: { anims }, name: "slime", setAttackAnimationImpactFrame: impacts.set.bind(impacts) } as never)
        expect(anims.createCalls).toBe(20)
        expect(Object.keys(atlas.animations)).toHaveLength(anims.createCalls)
        for (const [key, old] of anims.animations) {
            const [, action, direction] = key.split("-")
            const name = `${action}_${direction}`
            expect(atlas.animations[name]).toHaveLength(old.frames.length)
            expect(atlas.clips[name].frameRate).toBe(old.frameRate)
            expect(atlas.clips[name].impactFrame).toBe(impacts.get(action))
        }
        expect(atlas.meta.uniqueFrames).toBeLessThan(Object.keys(atlas.frames).length)
        expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(PROCEDURAL_ATLAS_BUDGET_BYTES)
    })

    it("keeps the raster on its feet and away from the edges", () => {
        for (const name of Object.keys(atlas.frames)) {
            const b = bounds(name)
            expect(Math.min(b.left, b.top, 63 - b.right), name).toBeGreaterThan(0)
            expect(Math.abs(b.bottom - SLIME_FEET.y), name).toBeLessThanOrEqual(GROUND_TOLERANCE)
        }
    })

    it("submerges the eyes and spreads the bell progressively; the back never has eyes", () => {
        expect(SLIME_SKIN.drawOrder.back).not.toContain("back-face")
        const melt = SLIME_SKIN.clips.find(c => c.action === "casting")!.frames.map(f => SLIME_POSES[f.pose])
        for (const [i, pose] of melt.entries()) {
            if (!i) continue
            expect(pose.bones!.body.sy).toBeLessThan(melt[i-1].bones!.body.sy!)
            expect(pose.bones!.body.sx).toBeGreaterThan(melt[i-1].bones!.body.sx!)
        }
        expect(melt.at(-1)!.effects!.eyes).toBe(0)
    })

    it.each(["attacking1", "attacking2"])("%s winds up, strikes towards the target and retracts", action => {
        for (const direction of ["left", "right"]) {
            const key = `${action}_${direction}`
            const frames = atlas.animations[key].map(bounds)
            const impact = atlas.clips[key].impactFrame! - 1
            expect(impact).toBeGreaterThanOrEqual(2)
            const reach = frames.map(b => direction === "left" ? 32 - b.left : b.right - 31)
            expect(reach[impact]).toBeGreaterThan(Math.max(...reach.slice(0, impact), reach.at(-1)!))
        }
        expect(bounds(`${action}_up_${atlas.clips[`${action}_up`].impactFrame! - 1}`).top).toBeLessThan(bounds(`${action}_down_${atlas.clips[`${action}_down`].impactFrame! - 1}`).top)
    })
})
