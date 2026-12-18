import { readFileSync } from "node:fs"
import { fireVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

/** Texture.customData as populated by Phaser's JSONHash parser. */
export const fxTextures = {
    get(key: string) {
        const visual = Object.values(fireVisuals).find((v) => v.textureKey === key)
        if (!visual) return undefined
        const customData = JSON.parse(readFileSync(`public/assets/particles/rig/${visual.id}.json`, "utf8"))
        return { customData, has: (name: string) => name in customData.frames }
    },
}
