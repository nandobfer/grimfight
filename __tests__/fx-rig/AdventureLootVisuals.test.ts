import { expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { adventureLootVisuals, EffectVisualRegistry } from "../../src/game/fx/visual/EffectVisualRegistry"

it("mantém pilha e feixes animados, ancorados e registrados", () => {
    for (const visual of Object.values(adventureLootVisuals)) {
        expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
        const atlas = JSON.parse(readFileSync(`public/assets/${visual.paths[1]}`, "utf8"))
        expect(atlas.meta.anchor.y).toBeGreaterThan(0.5)
        expect(atlas.clips.play.loop).toBe(true)
        expect(atlas.animations.play[0]).toBe(visual.firstFrame)
        expect(new Set(atlas.animations.play.map((n: string) => JSON.stringify(atlas.frames[n].frame))).size).toBeGreaterThan(1)
    }
})
