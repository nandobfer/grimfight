import { it, expect } from "vitest"
import { urielVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { fxTextures } from "../support/fxTextures"
it("loops only the persistent phases", () => {
    for (const [k, v] of Object.entries(urielVisuals)) {
        const a = fxTextures.get(v.textureKey)!.customData
        expect(a.clips.play.loop).toBe(["heat", "wings", "seal"].includes(k))
        expect(a.animations.play.length).toBe(a.clips.play.count)
    }
})
