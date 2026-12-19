import type { Game } from "../scenes/Game"
import { SAULO_GAS_CLOUD_DURATION_MS } from "../creature/classes/SauloPoisonGas"
import {
    SAULO_POISON_GAS_DEPTH,
    gasAtlasScale,
    gasFrameIndex,
    gasVisualRotation,
    type SauloGasAtlasMeta,
    type SauloGasCloud,
} from "./SauloPoisonGasGeometry"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

interface GasAtlasData {
    meta: SauloGasAtlasMeta
    animations: { play: string[] }
}

interface GasEntry {
    sprite: Phaser.GameObjects.Sprite
    frame: number
}

export class SauloPoisonGasFx {
    private readonly scene: Game
    private readonly frames: string[]
    private readonly spriteScale: number
    private readonly entries = new Map<SauloGasCloud, GasEntry>()
    private sequence = 0
    private destroyed = false

    constructor(scene: Game) {
        this.scene = scene
        const visual = poisonVisuals.gas
        const data = scene.textures.get(visual.textureKey).customData as GasAtlasData
        this.frames = data.animations.play
        this.spriteScale = gasAtlasScale(data.meta)
    }

    add(cloud: SauloGasCloud): void {
        if (this.destroyed || this.entries.has(cloud)) return
        const visual = poisonVisuals.gas
        const sprite = this.scene.add.sprite(cloud.x, cloud.y, visual.textureKey, visual.firstFrame)
        visual.createAnimation(sprite)
        this.scene.perRoundFx.add(sprite)
        sprite
            .setDepth(SAULO_POISON_GAS_DEPTH)
            .setScale(this.spriteScale)
            .setRotation(gasVisualRotation(this.sequence++, cloud.x, cloud.y))
        const frame = gasFrameIndex(cloud.age, SAULO_GAS_CLOUD_DURATION_MS, this.frames.length)
        if (frame !== 0) sprite.setFrame(this.frames[frame])
        this.entries.set(cloud, { sprite, frame })
    }

    sync(clouds: readonly SauloGasCloud[]): void {
        if (this.destroyed) return
        for (const cloud of clouds) {
            const entry = this.entries.get(cloud)
            if (!entry || entry.sprite.active === false || !entry.sprite.scene) continue
            const next = gasFrameIndex(cloud.age, SAULO_GAS_CLOUD_DURATION_MS, this.frames.length)
            if (next === entry.frame) continue
            entry.frame = next
            entry.sprite.setFrame(this.frames[next])
        }
    }

    remove(cloud: SauloGasCloud): void {
        if (this.destroyed) return
        const entry = this.entries.get(cloud)
        if (entry) {
            this.entries.delete(cloud)
            this.release(entry.sprite)
        }
    }

    destroy(): void {
        if (this.destroyed) return
        this.destroyed = true
        for (const entry of this.entries.values()) this.release(entry.sprite)
        this.entries.clear()
    }

    private release(object: Phaser.GameObjects.GameObject): void {
        if (!object.scene) return
        this.scene.perRoundFx?.remove(object, false, false)
        object.destroy()
    }
}
