import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"
import { SILVIA_CLIPS, SILVIA_FIST_OFFSET, SILVIA_KIT, SILVIA_POSES, SILVIA_RIG, SILVIA_SKIN } from "../../assets-src/creatures/silvia/silvia.skin"
import { expandClip, RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { SVG_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { apply, mirrorPoint, partMatrix, solveSkeleton, viewForDirection } from "../../scripts/creature-rig/skeleton"
import type { Point, RigDirection, RigView } from "../../scripts/creature-rig/types"
import { SILVIA_HAND_OFFSETS } from "../../src/game/creature/classes/SilviaChains"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"

// GRI-76: Silvia on the rig, measured with the exporter's own skeleton and part selection.
const VIEWS: readonly RigView[] = ["front", "back", "side"]
const PREFIX: Record<RigView, string> = { front: "f", back: "b", side: "s" }
/** How far (frame pixels) a fist may sit from the point the class launches its chain from. */
const CHAIN_ANCHOR_TOLERANCE = 3

const entry = CREATURE_RIGS.find((rig) => rig.name === "silvia")!

function clip(action: string) {
    return SILVIA_CLIPS.find((entry) => entry.action === action)!
}

/** Names (without the view prefix) of the parts a pose draws in a view. */
function drawn(pose: string, view: RigView): string[] {
    return visibleParts(SILVIA_RIG, SILVIA_SKIN, SILVIA_POSES[pose], view).map(({ part }) => part.id.slice(PREFIX[view].length + 1))
}

/** Both fists of a pose in the frame of a direction (the right direction mirrors the side view). */
function fists(pose: string, direction: RigDirection): Point[] {
    const { view, mirrored } = viewForDirection(direction)
    const world = solveSkeleton(SILVIA_RIG, SILVIA_POSES[pose], view)
    return (["handL", "handR"] as const).map((bone) => {
        const joint = SILVIA_RIG.joints[view][bone]
        const fist = apply(partMatrix(SILVIA_RIG, world, view, bone), { x: joint.x + SILVIA_FIST_OFFSET.x, y: joint.y + SILVIA_FIST_OFFSET.y })
        return mirrored ? mirrorPoint(fist, SILVIA_RIG.frameSize) : fist
    })
}

/** The chain points of the class (offsets from the sprite position) in frame pixels, through the sprite origin. */
function chainPoints(direction: RigDirection): Point[] {
    const origin = { x: entry.origin.x * SILVIA_RIG.frameSize, y: entry.origin.y * SILVIA_RIG.frameSize }
    return ([-1, 1] as const).map((side) => ({ x: origin.x + SILVIA_HAND_OFFSETS[direction][side].x, y: origin.y + SILVIA_HAND_OFFSETS[direction][side].y }))
}

describe("Silvia rig clips keep silvia.svg frame by frame", () => {
    it.each(SVG_SPRITESHEET_ANIMATIONS.map((animation) => [animation.key, animation] as const))("%s: same ticks as the legacy row", (key, animation) => {
        expect(expandClip(clip(key)).sequence).toHaveLength(animation.usedFramesPerRow)
    })

    it.each(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES))("%s lands on the legacy impact frame", (key, impact) => {
        const expanded = expandClip(clip(key))
        expect(expanded.impactFrame).toBe(impact)
        // At least two ticks of anticipation before the impact, and a follow-through after it.
        expect(impact - 1).toBeGreaterThanOrEqual(2)
        expect(expanded.sequence.length).toBeGreaterThan(impact)
    })

    it("exports with the SVG timing reference next to silvia.svg, without overflow or flight", () => {
        expect(entry.timing).toEqual(SVG_TIMING_REFERENCE)
        expect(entry.legacy).toMatchObject({ path: "spritesheets/characters/silvia.svg", layout: "svg" })
        expect(entry.texturePath).toBe("spritesheets/characters/silvia.png")
        expect(entry.portraitPath).toBe("portraits/silvia-rig.webp")
        expect(entry.drawMargins).toBeUndefined()
        expect(entry.locomotion).toBeUndefined()
    })
})

describe("Silvia wears her whole kit in every frame", () => {
    const played = [...new Set(SILVIA_CLIPS.flatMap((entry) => entry.frames.map((frame) => frame.pose)))]

    it.each(played)("%s: hair, ponytail, shirt, pants, both cuffs and both chains in every view", (pose) => {
        for (const view of VIEWS) expect(drawn(pose, view), `${pose} ${view}`).toEqual(expect.arrayContaining([...SILVIA_KIT]))
    })

    it("the kit parts are body parts with no effect, so no pose can fade them out", () => {
        for (const view of VIEWS) {
            for (const name of SILVIA_KIT) {
                const part = SILVIA_SKIN.parts.find((candidate) => candidate.id === `${PREFIX[view]}-${name}`)
                expect(part, `${view} ${name}`).toMatchObject({ layer: "body" })
                expect(part?.effect, `${view} ${name}`).toBeUndefined()
            }
        }
    })

    it("each chain hangs from its own cuff (the hand bone)", () => {
        for (const view of VIEWS) {
            expect(SILVIA_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-chain-l`)?.bone).toBe("handL")
            expect(SILVIA_SKIN.parts.find((part) => part.id === `${PREFIX[view]}-chain-r`)?.bone).toBe("handR")
        }
    })
})

describe("the Chains of the Matriarch leave from her fists", () => {
    const casting = expandClip(clip("casting"))
    const castPoses = [...new Set(casting.poses)]

    it.each(RIG_DIRECTIONS)("%s: in every casting frame each chain point has its own fist next to it", (direction) => {
        const points = chainPoints(direction)
        for (const pose of castPoses) {
            const [left, right] = fists(pose, direction)
            // Either pairing of the two fists with the two chain points, whichever is closer.
            const straight = Math.max(Math.hypot(left.x - points[0].x, left.y - points[0].y), Math.hypot(right.x - points[1].x, right.y - points[1].y))
            const crossed = Math.max(Math.hypot(left.x - points[1].x, left.y - points[1].y), Math.hypot(right.x - points[0].x, right.y - points[0].y))
            expect(Math.min(straight, crossed), `${pose} ${direction}`).toBeLessThanOrEqual(CHAIN_ANCHOR_TOLERANCE)
        }
    })

    it("the resting fists are far from the chain points: the casting poses are what put them there", () => {
        const points = chainPoints("down")
        const [left] = fists("idle_0", "down")
        expect(Math.min(...points.map((point) => Math.hypot(left.x - point.x, left.y - point.y)))).toBeGreaterThan(CHAIN_ANCHOR_TOLERANCE)
    })

    it("the channel shows the violet orb on every casting frame and the sparks at its peak", () => {
        for (const pose of castPoses) expect(SILVIA_POSES[pose].effects?.orb ?? 0, pose).toBeGreaterThan(0)
        expect(castPoses.some((pose) => (SILVIA_POSES[pose].effects?.sparkle ?? 0) > 0)).toBe(true)
    })

    it("facing away, the whip, its flash and the double-strike sparks are drawn over her head and body", () => {
        const back = SILVIA_SKIN.drawOrder.back
        const lastBody = Math.max(...["b-torso", "b-head", "b-hair", "b-ponytail", "b-upperarm-l", "b-upperarm-r"].map((id) => back.indexOf(id)))
        for (const effect of ["b-arc", "b-flash", "b-twin"]) expect(back.indexOf(effect), effect).toBeGreaterThan(lastBody)
    })

    it("the strikes show the chain whip, with the violet flash on the impact frame", () => {
        for (const action of ["attacking1", "attacking2"] as const) {
            const expanded = expandClip(clip(action))
            const impactPose = expanded.poses[expanded.sequence[expanded.impactFrame! - 1]]
            expect(SILVIA_POSES[impactPose].effects?.arc, action).toBe(1)
            expect(SILVIA_POSES[impactPose].effects?.flash ?? 0, action).toBeGreaterThan(0)
        }
    })
})

describe("the impact reads in every direction of the committed atlas", () => {
    const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", entry.atlasPath), "utf8")) as {
        frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>
        animations: Record<string, string[]>
    }
    const page = sharp(join(process.cwd(), "public/assets", entry.texturePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })

    /** Bright violet pixels of a frame as composed in the atlas (flash, sparks and glows; the shirt is far darker). */
    async function violet(frameName: string): Promise<number> {
        const { data, info } = await page
        const { x, y, w, h } = atlas.frames[frameName].frame
        let count = 0
        for (let row = y; row < y + h; row++) {
            for (let column = x; column < x + w; column++) {
                const at = (row * info.width + column) * info.channels
                const [r, g, b, a] = [data[at], data[at + 1], data[at + 2], data[at + 3]]
                if (a >= 128 && b >= 200 && r >= 140 && g < r) count++
            }
        }
        return count
    }

    it.each(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES))("%s: the impact frame facing away shows its flash as much as the others", async (action, impact) => {
        const counts = Object.fromEntries(
            await Promise.all(RIG_DIRECTIONS.map(async (direction) => [direction, await violet(atlas.animations[`${action}_${direction}`][impact - 1])] as const))
        )
        const idleUp = await violet(atlas.animations.idle_up[0])
        const others = RIG_DIRECTIONS.filter((direction) => direction !== "up").map((direction) => counts[direction])
        expect(counts.up - idleUp, JSON.stringify(counts)).toBeGreaterThan(0)
        expect(counts.up, JSON.stringify(counts)).toBeGreaterThanOrEqual(Math.min(...others) / 2)
    })
})
