import type { Game } from "../scenes/Game"
import { SAULO_GAS_CLOUD_DURATION_MS } from "../creature/classes/SauloPoisonGas"
import {
    SAULO_POISON_GAS_DEPTH,
    gasAtlasScale,
    gasFrameIndex,
    gasFrontPlacement,
    gasVisualRotation,
    type SauloGasAtlasMeta,
    type SauloGasCloud,
} from "./SauloPoisonGasGeometry"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

interface GasAtlasData {
    meta: SauloGasAtlasMeta
    animations: { play: string[] }
}

interface GasPlane {
    sprite: Phaser.GameObjects.Sprite
    frame: number
    frames: string[]
}

export class SauloPoisonGasFx {
    private readonly scene: Game
    private readonly entries = new Map<SauloGasCloud, [GasPlane, GasPlane]>()
    private sequence = 0
    private destroyed = false

    constructor(scene: Game) {
        this.scene = scene
    }

    add(cloud: SauloGasCloud): void {
        if (this.destroyed || this.entries.has(cloud)) return
        const {x, y} = cloud
        const angle = gasVisualRotation(this.sequence++, x, y)
        const grid = this.scene.grid
        const placement = gasFrontPlacement(angle, y, grid.worldToCell(x, y)?.row, grid.geometry())
        const back = this.plane(poisonVisuals.gas, x, y, cloud.age)
        back.sprite.setDepth(SAULO_POISON_GAS_DEPTH).setRotation(angle)
        const front = this.plane(poisonVisuals.gasFront, x + placement.offsetX, y + placement.offsetY, cloud.age, placement.height)
        front.sprite.setDepth(placement.depth)
        front.sprite.alpha = placement.alpha
        front.sprite.flipX = placement.flip
        this.entries.set(cloud, [back, front])
    }

    private plane(visual: typeof poisonVisuals.gas, x: number, y: number, age: number, height = 1): GasPlane {
        const data = this.scene.textures.get(visual.textureKey).customData as GasAtlasData
        const frames = data.animations.play
        const frame = gasFrameIndex(age, SAULO_GAS_CLOUD_DURATION_MS, frames.length)
        const sprite = this.scene.add.sprite(x, y, visual.textureKey, frames[frame])
        visual.createAnimation(sprite)
        this.scene.perRoundFx.add(sprite)
        const scale = gasAtlasScale(data.meta)
        sprite.setScale(scale, scale * height)
        return { sprite, frame, frames }
    }

    sync(clouds: readonly SauloGasCloud[]): void {
        if (this.destroyed) return
        for (const cloud of clouds) {
            const entry = this.entries.get(cloud)
            if (!entry) continue
            for (const plane of entry) {
                if (plane.sprite.active === false || !plane.sprite.scene) continue
                const next = gasFrameIndex(cloud.age, SAULO_GAS_CLOUD_DURATION_MS, plane.frames.length)
                if (next === plane.frame) continue
                plane.frame = next
                plane.sprite.setFrame(plane.frames[next])
            }
        }
    }

    remove(cloud: SauloGasCloud): void {
        if (this.destroyed) return
        const entry = this.entries.get(cloud)
        if (entry) {
            this.entries.delete(cloud)
            for (const plane of entry) this.release(plane.sprite)
        }
    }

    destroy(): void {
        if (this.destroyed) return
        this.destroyed = true
        for (const entry of this.entries.values()) for (const plane of entry) this.release(plane.sprite)
        this.entries.clear()
    }

    private release(object: Phaser.GameObjects.GameObject): void {
        if (!object.scene) return
        this.scene.perRoundFx?.remove(object, false, false)
        object.destroy()
    }
}
