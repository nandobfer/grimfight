import { readFileSync } from "node:fs"
import { EffectVisualRegistry } from "../../src/game/fx/visual/EffectVisualRegistry"
import { JsonAtlasEffectVisualDefinition } from "../../src/game/fx/visual/JsonAtlasEffectVisualDefinition"

/** Texture.customData as populated by Phaser's JSONHash parser. */
export const fxTextures = {
    get(key: string) {
        const visual = EffectVisualRegistry.get(key)
        if (!(visual instanceof JsonAtlasEffectVisualDefinition)) return undefined
        const customData = JSON.parse(readFileSync(`public/assets/particles/rig/${visual.id}.json`, "utf8"))
        return { customData, has: (name: string) => name in customData.frames }
    },
}
