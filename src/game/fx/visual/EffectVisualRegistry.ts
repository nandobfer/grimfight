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
export const iceVisuals = {
    iceshard: new JsonAtlasEffectVisualDefinition("iceshard", "fx-iceshard", "flight"),
    coldhit: new JsonAtlasEffectVisualDefinition("coldhit", "fx-coldhit", "contact"),
    blizzard: new JsonAtlasEffectVisualDefinition("blizzard", "fx-blizzard", "storm"),
    frozen: new JsonAtlasEffectVisualDefinition("frozen", "fx-frozen", "prison"),
}
export const poisonVisuals = {
    attack: new JsonAtlasEffectVisualDefinition("poison-attack", "poison_attack", "application"),
    hit: new JsonAtlasEffectVisualDefinition("poison-hit", "poison", "contact"),
}
export const lightningVisuals = {
    chainlightning: new JsonAtlasEffectVisualDefinition("chainlightning", "fx-chainlightning", "connection"),
    lightninghit: new JsonAtlasEffectVisualDefinition("lightninghit", "fx-lightninghit", "contact"),
}
export const holyVisuals = {
    bolt: new JsonAtlasEffectVisualDefinition("holybolt", "holybolt", "flight"),
    heal: new JsonAtlasEffectVisualDefinition("holy-heal", "holy_beam", "healing"),
    hit: new JsonAtlasEffectVisualDefinition("holy-hit", "fx-holyhit", "contact"),
}
for (const family of [fireVisuals, iceVisuals, poisonVisuals, lightningVisuals, holyVisuals]) {
    for (const visual of Object.values(family)) EffectVisualRegistry.register(visual.textureKey, visual)
}

export const arrowVisual = new JsonAtlasEffectVisualDefinition("arrow", "fx-arrow", "flight")
EffectVisualRegistry.register(arrowVisual.textureKey, arrowVisual)

export const magicShieldVisual = new JsonAtlasEffectVisualDefinition("magic-shield", "magic_shield", "activation")
EffectVisualRegistry.register(magicShieldVisual.textureKey, magicShieldVisual)
