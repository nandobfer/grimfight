import type { Game } from "../scenes/Game"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_RADIUS } from "../creature/classes/SauloPoisonGas"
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

// All emitters in one scene share the same local optical density. Only arrivals and
// departures affect neighbors; the animation loop never searches the board.
class FrontDensity {
    private static readonly scenes = new WeakMap<Game, Map<string, Set<FrontDensity>>>()
    private readonly cells: Map<string, Set<FrontDensity>>
    private readonly col: number
    private readonly row: number
    private weight = 0

    constructor(scene: Game, private readonly sprite: Phaser.GameObjects.Sprite, private readonly alpha: number) {
        this.cells = FrontDensity.scenes.get(scene) ?? new Map()
        FrontDensity.scenes.set(scene, this.cells)
        this.col = Math.floor(sprite.x / SAULO_GAS_RADIUS)
        this.row = Math.floor(sprite.y / SAULO_GAS_RADIUS)
        const key = `${this.col}:${this.row}`
        const cell = this.cells.get(key) ?? new Set<FrontDensity>()
        this.adjust(1)
        cell.add(this)
        this.cells.set(key, cell)
        this.apply()
    }

    private apply() {
        if (this.sprite.scene) this.sprite.alpha = this.alpha / Math.min(2.6, 1 + .42 * Math.max(0, this.weight))
    }

    private adjust(sign: number) {
        for (let x = this.col - 1; x <= this.col + 1; x++) {
            for (let y = this.row - 1; y <= this.row + 1; y++) {
                const cell = this.cells.get(`${x}:${y}`)
                if (!cell) continue
                for (const other of cell) {
                    const distance = Math.hypot(this.sprite.x - other.sprite.x, this.sprite.y - other.sprite.y)
                    if (distance >= SAULO_GAS_RADIUS) continue
                    const contribution = sign * (1 - distance / SAULO_GAS_RADIUS)
                    this.weight += contribution
                    other.weight += contribution
                    other.apply()
                }
            }
        }
    }

    release() {
        const key = `${this.col}:${this.row}`
        const cell = this.cells.get(key)
        if (!cell?.delete(this)) return
        if (!cell.size) this.cells.delete(key)
        this.adjust(-1)
    }
}

export class SauloPoisonGasFx {
    private readonly scene: Game
    private readonly entries = new Map<SauloGasCloud, [GasPlane, GasPlane & { density: FrontDensity }]>()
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
        const placement = gasFrontPlacement(angle, y, grid.geometry())
        const back = this.plane(poisonVisuals.gas, x, y, cloud.age)
        back.sprite.setDepth(SAULO_POISON_GAS_DEPTH).setRotation(angle)
        const front = this.plane(poisonVisuals.gasFront, x + placement.offsetX, y + placement.offsetY, cloud.age, placement.width, placement.height)
        front.sprite.setDepth(placement.depth)
        front.sprite.flipX = placement.flip
        this.entries.set(cloud, [back, {...front, density: new FrontDensity(this.scene, front.sprite, placement.alpha)}])
    }

    private plane(visual: typeof poisonVisuals.gas, x: number, y: number, age: number, width = 1, height = 1): GasPlane {
        const data = this.scene.textures.get(visual.textureKey).customData as GasAtlasData
        const frames = data.animations.play
        const frame = gasFrameIndex(age, SAULO_GAS_CLOUD_DURATION_MS, frames.length)
        const sprite = this.scene.add.sprite(x, y, visual.textureKey, frames[frame])
        visual.createAnimation(sprite)
        this.scene.perRoundFx.add(sprite)
        const scale = gasAtlasScale(data.meta)
        sprite.setScale(scale * width, scale * height)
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
            entry[1].density.release()
            for (const plane of entry) this.release(plane.sprite)
        }
    }

    destroy(): void {
        if (this.destroyed) return
        this.destroyed = true
        for (const entry of this.entries.values()) {
            entry[1].density.release()
            for (const plane of entry) this.release(plane.sprite)
        }
        this.entries.clear()
    }

    private release(object: Phaser.GameObjects.GameObject): void {
        if (!object.scene) return
        this.scene.perRoundFx?.remove(object, false, false)
        object.destroy()
    }
}
