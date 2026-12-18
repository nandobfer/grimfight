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
for (const visual of Object.values(fireVisuals)) EffectVisualRegistry.register(visual.textureKey, visual)

export const arrowVisual = new JsonAtlasEffectVisualDefinition("arrow", "fx-arrow", "flight")
EffectVisualRegistry.register(arrowVisual.textureKey, arrowVisual)
