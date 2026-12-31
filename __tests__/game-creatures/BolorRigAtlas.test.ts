import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import sharp from "sharp"
import { setup } from "../support/bolor"
import { creatureRig, characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { getJsonAtlasImpactFrames } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { shortIdleClips } from "../support/rigClips"

it("reproduz os quadros exportados, com pés, impactos e retrato do rig", async () => {
    const { scene, a } = setup()
    const rig = creatureRig(a.name)
    const data = JSON.parse(readFileSync("public/assets/" + rig.atlasPath, "utf8"))
    expect(data.meta.feet).toEqual({ x: 32, y: 56 })
    expect(data.meta.origin).toEqual({ x: 0.5, y: 0.75 })
    const impacts = getJsonAtlasImpactFrames(data)
    for (const { key, frameCount } of shortIdleClips) {
        for (const direction of ["up", "left", "down", "right"] as const) {
            const frames = scene.anims.get(creatureAnimationKey(a.name, key, direction)).frames
            expect(frames).toHaveLength(frameCount)
            expect(frames.map((f) => f.textureFrame)).toEqual(data.animations[`${key}_${direction}`])
        }
        if (key.startsWith("attacking")) {
            expect(impacts.get(key)).toBeGreaterThan(0)
            expect(a.getAttackAnimationImpactFrame(key)).toBe(impacts.get(key))
        }
    }
    expect((await sharp("public/assets/" + characterPortraitPath(a.name)).metadata()).format).toBe("webp")
})
