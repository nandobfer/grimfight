import { EffectVisualDefinition } from "./EffectVisualDefinition"
import { JsonAtlasEffectVisualDefinition } from "./JsonAtlasEffectVisualDefinition"

export class EffectVisualRegistry {
    private static registry = new Map<string, EffectVisualDefinition>()

    static register(name: string, visual: EffectVisualDefinition): void {
        this.registry.set(name, visual)
    }

    static get(name: string): EffectVisualDefinition | undefined {
        return this.registry.get(name)
    }

    static preload(scene: Phaser.Scene): void {
        for (const visual of this.registry.values()) {
            visual.preload(scene)
        }
    }
}

export const fireVisuals = {
    fireball: new JsonAtlasEffectVisualDefinition("fireball", "fx-fireball", "flight"),
    firehit: new JsonAtlasEffectVisualDefinition("firehit", "fx-firehit", "contact"),
    explosion: new JsonAtlasEffectVisualDefinition("explosion", "explosion", "burst"),
}
export const lightningVisuals = {
    chainlightning: new JsonAtlasEffectVisualDefinition("chainlightning", "fx-chainlightning", "connection"),
    lightninghit: new JsonAtlasEffectVisualDefinition("lightninghit", "fx-lightninghit", "contact"),
}
for (const visual of [...Object.values(fireVisuals), ...Object.values(lightningVisuals)]) EffectVisualRegistry.register(visual.textureKey, visual)
