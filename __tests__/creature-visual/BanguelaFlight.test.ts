import { impactFraction } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { BANGUELA_CLIPS, BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG, BANGUELA_SKIN } from "../../assets-src/creatures/banguela/banguela.skin"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { clipImpactFraction, clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { portraitPoseName } from "../../scripts/creature-rig/portrait"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { legacyAnimationFrames } from "../../src/preview/previewCompare"
import { compareSources } from "../../src/preview/previewSources"
import { groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"

// GRI-59: Banguela on the rig atlas, a small dragon always in the air, whose legacy class plays the
// spellcaster rows shared with Megumin and Jadis (`LpcSpellcasterLayout`).

const root = process.cwd()
const entry = CREATURE_RIGS.find((rig) => rig.name === "banguela")!
const committed = (path: string) => JSON.parse(readFileSync(join(root, "public/assets", path), "utf8")) as JsonAtlasData & {
    animations: Record<string, string[]>
    meta: { creature: string;  }
}
const atlas = committed(entry.atlasPath)

describe("Banguela uses the shared spellcaster contract", () => {
    it("keeps the legacy timing: clips accepted against the spellcaster reference and rejected against the default LPC one", () => {
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, RIG_TIMING.spellcaster)).toEqual([])
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, RIG_TIMING.melee).some((problem) => problem.startsWith("attacking"))).toBe(true)
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(BANGUELA_CLIPS.find((candidate) => candidate.action === action)!)
            expect(clipImpactFraction(clip)).toBeCloseTo(RIG_TIMING.spellcaster.impactFractions[action], 9)
            expect(clip.impactFrame! - 1).toBeGreaterThanOrEqual(2)
            expect(clip.sequence.length - clip.impactFrame!).toBeGreaterThanOrEqual(1)
            const impacts = getJsonAtlasImpactFrames(atlas)
            expect(impactFraction(impacts.get(action)!, atlas.animations[`${action}_down`].length)).toBeCloseTo(RIG_TIMING.spellcaster.impactFractions[action], 9)
        }
    })

})

describe("Banguela is a small dragon, always flying", () => {
    it("is exported as a flying creature, with the clearance of his skin, over the shared feet pivot", () => {
        expect(entry.locomotion).toBe(BANGUELA_HOVER)
        expect(BANGUELA_HOVER.kind).toBe("flying")
        expect(BANGUELA_HOVER.minClearance).toBeGreaterThan(0)
        expect(entry.rig).toBe(BANGUELA_RIG)
        expect(entry.feet).toEqual(HUMANOID_FEET)
        for (const view of ["front", "back", "side"] as const) expect(BANGUELA_RIG.joints[view][BANGUELA_RIG.rootBone]).toEqual(HUMANOID_FEET)
    })

    it("never plants his feet: no pose is built with plantFeet", () => {
        expect(readFileSync(join(root, "assets-src/creatures/banguela/banguela.skin.ts"), "utf8")).not.toContain("plantFeet")
    })

    it("keeps every bone of the body above the clearance line in every pose the clips play (through the real rig chain)", () => {
        const ceiling = HUMANOID_FEET.y - BANGUELA_HOVER.minClearance
        // Only the ground contact, the shadow and the channel embers live on the ground.
        const ground = new Set([BANGUELA_RIG.rootBone, "shadow", "fxAura"])
        const played = new Set(BANGUELA_CLIPS.flatMap((clip) => clip.frames.map((frame) => frame.pose)))
        for (const pose of played) {
            for (const view of ["front", "back", "side"] as RigView[]) {
                for (const [bone, matrix] of solveSkeleton(BANGUELA_RIG, BANGUELA_POSES[pose], view)) {
                    if (ground.has(bone)) continue
                    expect(apply(matrix, { x: 0, y: 0 }).y, `${pose} ${view} ${bone}`).toBeLessThan(ceiling)
                }
            }
        }
    })

    it("takes the portrait from the first idle pose", () => {
        const idle = BANGUELA_CLIPS.find((clip) => clip.action === "idle")!
        expect(BANGUELA_SKIN.portrait?.pose).toBeUndefined()
        expect(portraitPoseName(BANGUELA_SKIN, BANGUELA_POSES)).toBe(idle.frames[0].pose)
    })
})
