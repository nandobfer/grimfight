import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { BANGUELA_CLIPS, BANGUELA_HOVER, BANGUELA_POSES, BANGUELA_RIG, BANGUELA_SKIN } from "../../assets-src/creatures/banguela/banguela.skin"
import { HUMANOID_FEET } from "../../assets-src/creatures/rig/humanoid"
import { clipImpactFraction, clipProblems, expandClip } from "../../scripts/creature-rig/clips"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { portraitPoseName } from "../../scripts/creature-rig/portrait"
import { LPC_SPELLCASTER_TIMING_REFERENCE, LPC_TIMING_REFERENCE } from "../../scripts/creature-rig/reference"
import { apply, solveSkeleton } from "../../scripts/creature-rig/skeleton"
import type { RigView } from "../../scripts/creature-rig/types"
import { rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPELLCASTER_ATTACK, LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { impactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { legacyAnimationFrames } from "../../src/preview/previewCompare"
import { compareSources } from "../../src/preview/previewSources"
import { groupRigAtlasFiles } from "../../vite/assetPreviewManifest.mjs"

// GRI-59: Banguela on the rig atlas, a small dragon always in the air, whose legacy class plays the
// spellcaster rows shared with Megumin and Jadis (`LpcSpellcasterLayout`).

const root = process.cwd()
const entry = CREATURE_RIGS.find((rig) => rig.name === "banguela")!
const committed = (path: string) => JSON.parse(readFileSync(join(root, "public/assets", path), "utf8")) as JsonAtlasData & {
    animations: Record<string, string[]>
    meta: { creature: string; legacy: Record<string, unknown> }
}
const atlas = committed(entry.atlasPath)

describe("Banguela uses the shared spellcaster contract", () => {
    it("is exported like Megumin: spellcast attack rows, shoot row as casting, spellcaster timing, -rig paths", () => {
        const paths = rigAtlasPaths({ name: "banguela", kind: "character", legacy: "lpc" })
        expect({ texturePath: entry.texturePath, atlasPath: entry.atlasPath }).toEqual({ texturePath: paths.texturePath, atlasPath: paths.atlasPath })
        expect(entry.texturePath).not.toBe(paths.legacyPath)
        expect(entry.legacy).toEqual({ path: paths.legacyPath, layout: "lpc", attacks: LPC_SPELLCASTER_ATTACK_ROWS, casting: LPC_SPELLCASTER_CASTING })
        expect(entry.timing).toBe(LPC_SPELLCASTER_TIMING_REFERENCE)
        const megumin = CREATURE_RIGS.find((rig) => rig.name === "megumin")!
        expect({ attacks: entry.legacy.attacks, casting: entry.legacy.casting }).toEqual({ attacks: megumin.legacy.attacks, casting: megumin.legacy.casting })
    })

    it("the class applies those rows through the shared Character method, like Megumin's, with no extraction of its own", () => {
        // Behaviour (the legacy sheet goes through the shared method) is covered in BanguelaRigAtlas.test.ts.
        // Banguela, Megumin and Melo extend LpcSpellcasterCharacter, whose single extraction calls the shared method.
        const base = readFileSync(join(root, "src/game/creature/character/LpcSpellcasterCharacter.ts"), "utf8")
        expect(base).toContain("this.extractLpcSpellcasterAnimations()")
        for (const file of ["Banguela.ts", "Mage.ts", "Melo.ts"]) {
            const source = readFileSync(join(root, "src/game/creature/classes", file), "utf8")
            expect(source, file).toContain("extends LpcSpellcasterCharacter")
            expect(source, file).not.toContain("extractAttackingAnimation")
            expect(source, file).not.toContain("extractAnimationsFromSpritesheet(")
            expect(source, file).not.toContain("LPC_SPELLCASTER_ANIMATIONS")
        }
    })

    it("keeps the legacy timing: clips accepted against the spellcaster reference and rejected against the default LPC one", () => {
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, LPC_SPELLCASTER_TIMING_REFERENCE)).toEqual([])
        expect(clipProblems(BANGUELA_CLIPS, BANGUELA_POSES, LPC_TIMING_REFERENCE).some((problem) => problem.startsWith("attacking"))).toBe(true)
        for (const action of ["attacking1", "attacking2"] as const) {
            const clip = expandClip(BANGUELA_CLIPS.find((candidate) => candidate.action === action)!)
            expect(clipImpactFraction(clip)).toBeCloseTo(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions[action], 9)
            expect(clip.impactFrame! - 1).toBeGreaterThanOrEqual(2)
            expect(clip.sequence.length - clip.impactFrame!).toBeGreaterThanOrEqual(1)
            const impacts = getJsonAtlasImpactFrames(atlas)
            expect(impactFraction(impacts.get(action)!, atlas.animations[`${action}_down`].length)).toBeCloseTo(LPC_SPELLCASTER_TIMING_REFERENCE.impactFractions[action], 9)
        }
    })

    it("carries the rows from the exporter's JSON through the manifest to the preview comparison", () => {
        // The committed JSON is the exporter's output: meta.legacy as written by buildCreatureAtlasJson.
        expect(atlas.meta.legacy).toEqual({ path: entry.legacy.path, layout: "lpc", attacks: { ...LPC_SPELLCASTER_ATTACK_ROWS }, casting: { ...LPC_SPELLCASTER_CASTING } })
        const texture = entry.texturePath.split("/").pop()!
        const json = entry.atlasPath.split("/").pop()!
        const [group] = groupRigAtlasFiles([texture, json], (file: string) => (file === json ? atlas : undefined))
        expect(group.name).toBe("banguela")
        const [legacy] = compareSources({ type: "creature", name: group.name, label: group.name, path: "", atlas: group.atlas, legacy: group.legacy })
        if (legacy.kind !== "legacy") throw new Error("the comparison has no legacy column")

        for (const column of [0, 1, 2, 3]) {
            for (const action of ["attacking1", "attacking2"]) {
                const frames = legacyAnimationFrames(legacy.layout, action, column, legacy.attack, legacy.attacks, legacy.casting)!
                expect(frames).toMatchObject({
                    start: LPC_SPELLCASTER_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
                    frameCount: LPC_SPELLCASTER_ATTACK.usedFramesPerRow,
                    impactFrame: LPC_SPELLCASTER_ATTACK.impactFrame,
                })
            }
            const casting = legacyAnimationFrames(legacy.layout, "casting", column, legacy.attack, legacy.attacks, legacy.casting)!
            expect(casting).toEqual({
                start: LPC_SPELLCASTER_CASTING.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
                end: LPC_SPELLCASTER_CASTING.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + LPC_SPELLCASTER_CASTING.usedFramesPerRow - 1,
                frameCount: LPC_SPELLCASTER_CASTING.usedFramesPerRow,
                frameRate: lpcSpritesheetFrameRate(LPC_SPELLCASTER_CASTING.usedFramesPerRow),
                impactFrame: undefined,
            })
        }
        // Without the row (the default LPC creatures) the casting column stays empty.
        expect(legacyAnimationFrames("lpc", "casting", 0, undefined, LPC_SPELLCASTER_ATTACK_ROWS)).toBeUndefined()
    })

    it("the other spellcasters' committed atlases carry the casting row too", () => {
        for (const name of ["megumin", "jadis"]) {
            const rig = CREATURE_RIGS.find((candidate) => candidate.name === name)!
            expect(committed(rig.atlasPath).meta.legacy.casting, name).toEqual({ ...LPC_SPELLCASTER_CASTING })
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
