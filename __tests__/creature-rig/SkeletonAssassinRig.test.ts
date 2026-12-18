import { readFileSync, statSync } from "node:fs"
import sharp from "sharp"
import { expect, it } from "vitest"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SKELETON_RIG, skeletonBoneParts } from "../../assets-src/creatures/skeleton/skeletonFamily"
import { SKELETON_CLIPS } from "../../assets-src/creatures/skeleton/skeleton.skin"
import { LPC_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/LpcSpritesheetLayout"

const entry = CREATURE_RIGS.find(row => row.name === "skeleton_assassin")!
const { skin, poses } = entry
const png = `public/assets/${entry.texturePath}`
const json = `public/assets/${entry.atlasPath}`

it("keeps the family skeleton and the full kit, with weapon trails at impact and follow-through", () => {
    expect(skin.clips).toEqual(SKELETON_CLIPS)
    expect(entry.rig.bones).toEqual(expect.arrayContaining(SKELETON_RIG.bones))
    for (const view of ["front", "back", "side"] as const) {
        const parts = skin.parts.filter(part => part.view === view && skin.drawOrder[view].includes(part.id))
        expect(parts).toEqual(expect.arrayContaining(skeletonBoneParts(view)))
        for (const clip of skin.clips) {
            let tick = 1
            for (const frame of clip.frames) {
                const pose = poses[frame.pose]
                const visible = parts.filter(part => !part.effect || (pose.effects?.[part.effect] ?? 0) > 0)
                const slots = visible.map(part => part.id.slice(2))
                expect(slots, frame.pose).toEqual(expect.arrayContaining(["coat", "hood", "boot-l", "boot-r", "blade"]))
                expect(visible.find(part => part.id.endsWith("-blade"))?.bone).toBe("weapon")
                if (frame.impact && (clip.action === "attacking1" || clip.action === "attacking2")) {
                    expect(tick).toBe(LPC_SPRITESHEET_IMPACT_FRAMES[clip.action])
                    expect(slots).toContain(clip.action === "attacking1" ? "flash" : "cut")
                    expect(clip.frames.slice(0, clip.frames.indexOf(frame)).some(f => (f.hold ?? 1) >= 2)).toBe(true)
                } else if (!frame.pose.endsWith("follow")) {
                    expect(slots).not.toContain("flash")
                    expect(slots).not.toContain("cut")
                }
                tick += frame.hold ?? 1
            }
        }
    }
})

it("fits the download budget and keeps every opaque pixel inside the frame and above the feet", async () => {
    expect(statSync(png).size + statSync(json).size).toBeLessThanOrEqual(300_000)
    type Rect = { x: number; y: number; w: number; h: number }
    const atlas: { frames: Record<string, { frame: Rect; spriteSourceSize: Rect }> } = JSON.parse(readFileSync(json, "utf8"))
    const { info, data } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
    for (const [name, { frame, spriteSourceSize: trim }] of Object.entries(atlas.frames)) {
        let bottom = -1
        for (let y = 0; y < frame.h; y++) for (let x = 0; x < frame.w; x++) {
            if (data[((frame.y + y) * info.width + frame.x + x) * 4 + 3] < 128) continue
            bottom = trim.y + y
            if (trim.x + x <= 0 || trim.x + x >= 63 || bottom <= 0) throw Error(`${name} touches frame border`)
        }
        expect(bottom, name).toBeGreaterThan(0)
        expect(bottom, name).toBeLessThanOrEqual(entry.feet.y)
    }
})
