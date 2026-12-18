import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { GROK_CLIPS, GROK_POSES, GROK_RIG, GROK_SKIN } from "../../assets-src/creatures/grok/grok.skin"
import { expandClip } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { lowestOpaqueRow, OPAQUE_ALPHA } from "../../scripts/creature-rig/airborne"
import { apply, partMatrix, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import type { RigView } from "../../scripts/creature-rig/types"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME } from "../../src/game/creature/visual/LpcSpritesheetLayout"

// GRI-54 (plan v2, owner decision): Grok fights with a hatchet in each hand and wears a mohawk. The
// two weapons ride a local `weaponL` bone next to the shared `weapon` bone; every frame of every clip
// carries the whole kit. Measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }
/** The kit: slot (part name without the view prefix) and the bone that carries it. */
const KIT = [
    { slot: "hatchet-r", bone: "weapon", hand: "handR" },
    { slot: "hatchet-l", bone: "weaponL", hand: "handL" },
] as const
const FRAME = GROK_RIG.frameSize

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(GROK_RIG, GROK_SKIN, GROK_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

/** The pose names a clip plays, tick by tick. */
function ticks(clip: (typeof GROK_CLIPS)[number]): string[] {
    const expanded = expandClip(clip)
    return expanded.sequence.map((index) => expanded.poses[index])
}

const playedPoses = GROK_CLIPS.map((clip) => ({ action: clip.action, sequence: ticks(clip) }))

describe("Grok's rig holds a hatchet in each hand (GRI-54)", () => {
    it("adds a left weapon bone on the left hand next to the shared right one, gripped at each hand", () => {
        const parentOf = (bone: string) => GROK_RIG.bones.find((entry) => entry.name === bone)?.parent
        for (const { bone, hand } of KIT) {
            expect(parentOf(bone), bone).toBe(hand)
            for (const view of VIEWS) expect(GROK_RIG.joints[view][bone], `${bone} ${view}`).toEqual(GROK_RIG.joints[view][hand])
        }
    })

    it("draws both hatchets and the mohawk in every view, never tied to a pose effect", () => {
        for (const view of VIEWS) {
            const order = GROK_SKIN.drawOrder[view].map((id) => id.slice(PREFIX[view].length + 1))
            for (const { slot, bone } of KIT) {
                expect(order, `${slot} ${view}`).toContain(slot)
                const part = GROK_SKIN.parts.find((entry) => entry.id === `${PREFIX[view]}-${slot}`)!
                expect(part.bone).toBe(bone)
                expect(part.effect, `${slot} ${view}`).toBeUndefined()
            }
            expect(order).toContain("mohawk")
            expect(GROK_SKIN.parts.find((entry) => entry.id === `${PREFIX[view]}-mohawk`)?.bone).toBe("head")
        }
    })

    it.each(playedPoses.map(({ action, sequence }) => [action, sequence] as const))("%s: every frame carries both hatchets in the fists and inside the frame", (_action, sequence) => {
        for (const pose of new Set(sequence)) {
            for (const view of VIEWS) {
                const parts = drawn(pose, view)
                expect(parts, `${pose} ${view}`).toContain("mohawk")
                const world = solveSkeleton(GROK_RIG, GROK_POSES[pose], view)
                for (const { slot, bone, hand } of KIT) {
                    expect(parts, `${pose} ${view}`).toContain(slot)
                    const grip = apply(partMatrix(GROK_RIG, world, view, bone), GROK_RIG.joints[view][bone])
                    const fist = apply(partMatrix(GROK_RIG, world, view, hand), GROK_RIG.joints[view][hand])
                    expect(grip.x, `${slot} ${pose} ${view}`).toBeCloseTo(fist.x, 6)
                    expect(grip.y, `${slot} ${pose} ${view}`).toBeCloseTo(fist.y, 6)
                    // The head of the hatchet, at the far end of the haft below the grip in the rest art.
                    const restGrip = GROK_RIG.joints[view][bone]
                    const head = apply(partMatrix(GROK_RIG, world, view, bone), { x: restGrip.x, y: restGrip.y + 8 })
                    for (const value of [head.x, head.y]) {
                        expect(value, `${slot} head ${pose} ${view}`).toBeGreaterThanOrEqual(0)
                        expect(value, `${slot} head ${pose} ${view}`).toBeLessThanOrEqual(FRAME)
                    }
                }
            }
        }
    })

    it.each([
        ["attacking1", "chop"],
        ["attacking2", "slash"],
    ] as const)("%s keeps the LPC row's length and impact, and its impact frame shows the %s", (action, effect) => {
        const definition = GROK_CLIPS.find((entry) => entry.action === action)!
        const clip = expandClip(definition)
        const sequence = ticks(definition)
        const row = LPC_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
        expect(sequence).toHaveLength(row.usedFramesPerRow)
        expect(clip.impactFrame).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        const impactPose = sequence[clip.impactFrame! - 1]
        for (const view of VIEWS) expect(drawn(impactPose, view), `${impactPose} ${view}`).toContain(effect)
        // The wind-up before the impact does not show it yet.
        expect(drawn(sequence[0], "front")).not.toContain(effect)
    })
})

// The committed atlas, measured frame by frame on its 64x64 logical frame (review round 1 of plan v2).
const paths = rigAtlasPaths({ name: "grok", kind: "character", legacy: "lpc" })
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", paths.atlasPath), "utf8")) as {
    frames: Record<string, { frame: { x: number; y: number; w: number; h: number }; spriteSourceSize: { x: number; y: number } }>
    animations: Record<string, string[]>
    clips: Record<string, { impactFrame?: number }>
    meta: { feet: { x: number; y: number } }
}

async function atlasFrames(): Promise<Map<string, Uint8Array>> {
    const { data, info } = await sharp(join(process.cwd(), "public/assets", paths.texturePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const frames = new Map<string, Uint8Array>()
    for (const [name, { frame, spriteSourceSize }] of Object.entries(atlas.frames)) {
        const pixels = new Uint8Array(FRAME * FRAME * 4)
        for (let y = 0; y < frame.h; y++) {
            for (let x = 0; x < frame.w; x++) {
                const tx = x + spriteSourceSize.x
                const ty = y + spriteSourceSize.y
                if (tx < 0 || ty < 0 || tx >= FRAME || ty >= FRAME) continue
                const from = ((frame.y + y) * info.width + frame.x + x) * 4
                pixels.set(data.subarray(from, from + 4), (ty * FRAME + tx) * 4)
            }
        }
        frames.set(name, pixels)
    }
    return frames
}

/** Near-white opaque pixels: the chop spark (the haft, skin and steel are darker). */
function sparkPixels(pixels: Uint8Array): number {
    let count = 0
    for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index + 3] >= OPAQUE_ALPHA && pixels[index] >= 240 && pixels[index + 1] >= 235 && pixels[index + 2] >= 215) count++
    }
    return count
}

describe("Grok's committed atlas frames (GRI-54)", () => {
    it("never paints a body or contour pixel below the feet line, walking included (the shadow aside)", async () => {
        const frames = await atlasFrames()
        const below = [...frames].filter(([, pixels]) => (lowestOpaqueRow(pixels, FRAME) ?? 0) > atlas.meta.feet.y).map(([name]) => name)
        expect(below).toEqual([])
    })

    it("shows the chop spark on the impact frame of the hooking cut in every direction, the back included", async () => {
        const frames = await atlasFrames()
        for (const direction of ["up", "left", "down", "right"]) {
            const key = `attacking1_${direction}`
            const played = atlas.animations[key]
            const impact = atlas.clips[key].impactFrame!
            const atImpact = sparkPixels(frames.get(played[impact - 1])!)
            const beforeImpact = Math.max(...played.slice(0, impact - 1).map((name) => sparkPixels(frames.get(name)!)))
            // The spark stays visible in the composed frame: clearly brighter than any wind-up frame.
            expect(atImpact, key).toBeGreaterThan(beforeImpact + 4)
        }
    })
})
