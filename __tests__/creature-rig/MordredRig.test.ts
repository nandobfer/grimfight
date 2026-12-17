import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { MORDRED_POSES, MORDRED_RIG, MORDRED_SKIN } from "../../assets-src/creatures/mordred/mordred.skin"
import { RIG_DIRECTIONS } from "../../scripts/creature-rig/clips"
import { extractSvgContent } from "../../scripts/creature-rig/compose"
import { createPartBoundsCache, partRestBounds, transformedBounds } from "../../scripts/creature-rig/render"
import { apply, partMatrix, rootContact, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"

// GRI-47: Mordred's rig keeps the ground line in every strike, and the strikes seen from behind
// (facing up) still read: the effects leave the silhouette instead of hiding behind the hood.

const views: RigView[] = ["front", "back", "side"]
const attackPoses = Object.entries(MORDRED_POSES).filter(([name]) => name.startsWith("atk"))
const defs = MORDRED_SKIN.sources.map((source) => extractSvgContent(readFileSync(join(process.cwd(), "assets-src/creatures/mordred", source), "utf8"))).join("\n")

/** Where a bone's joint lands for a pose, in frame pixels of a view. */
function jointAt(pose: (typeof attackPoses)[number][1], view: RigView, bone: string) {
    return apply(solveSkeleton(MORDRED_RIG, pose, view).get(bone)!, { x: 0, y: 0 })
}

async function partBox(pose: (typeof attackPoses)[number][1], partId: string, cache: ReturnType<typeof createPartBoundsCache>) {
    const part = MORDRED_SKIN.parts.find((entry) => entry.id === partId)!
    const rest = await partRestBounds(MORDRED_RIG, defs, partId, 2, cache)
    return transformedBounds(rest, partMatrix(MORDRED_RIG, solveSkeleton(MORDRED_RIG, pose, part.view), part.view, part.bone))
}

describe("Mordred rig (GRI-47)", () => {
    it("keeps the ground contact on the standard feet pivot in every pose and direction", () => {
        for (const [poseName, pose] of Object.entries(MORDRED_POSES)) {
            for (const direction of RIG_DIRECTIONS) {
                const contact = rootContact(MORDRED_RIG, pose, direction)
                expect(contact.x, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.x, 6)
                expect(contact.y, `${poseName} ${direction}`).toBeCloseTo(HUMANOID_FEET.y, 6)
            }
        }
    })

    it("no strike pushes a foot below its rest height, in any view (crouches bend the body, not the ground line)", () => {
        expect(attackPoses.length).toBeGreaterThan(0)
        for (const view of views) {
            for (const foot of ["footL", "footR"]) {
                const rest = MORDRED_RIG.joints[view][foot].y
                for (const [poseName, pose] of attackPoses) {
                    expect(jointAt(pose, view, foot).y, `${poseName} ${view} ${foot}`).toBeLessThanOrEqual(rest + 1e-6)
                }
            }
        }
    })

    it("seen from behind, every strike effect reaches past the hood instead of hiding behind it", async () => {
        const cache = createPartBoundsCache()
        const effectParts = MORDRED_SKIN.parts.filter((part) => part.view === "back" && part.effect && ["slash", "thrust"].includes(part.effect))
        expect(effectParts.map((part) => part.effect).sort()).toEqual(["slash", "thrust"])

        let checked = 0
        for (const [poseName, pose] of attackPoses) {
            const hood = await partBox(pose, "b-hood", cache)
            for (const part of effectParts) {
                if (!pose.effects?.[part.effect!]) continue
                const effect = await partBox(pose, part.id, cache)
                const label = `${poseName} ${part.id}`
                // Above the hood, and out to the side of it: never a box contained in the silhouette.
                expect(effect.minY, label).toBeLessThan(hood.minY - 2)
                expect(effect.minX, label).toBeLessThan(hood.minX)
                if (part.effect === "slash") expect(effect.maxX, label).toBeGreaterThan(hood.maxX)
                checked += 1
            }
        }
        expect(checked).toBeGreaterThan(1)
    })
})
