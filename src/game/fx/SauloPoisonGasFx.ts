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
    clips: { play: { phases: [string, number][] } }
}

interface GasPlane {
    sprite: Phaser.GameObjects.Sprite
    frame: number
    frames: string[]
    data: GasAtlasData
}

// Only arrivals search the local grid. Fading and disposal reuse the stationary links.
class FrontDensity {
    private static readonly scenes = new WeakMap<Game, Map<string, Set<FrontDensity>>>()
    private readonly neighbors = new Map<FrontDensity, number>()
    private readonly bank: Set<FrontDensity>
    private readonly bankKey: string
    private readonly fadeStart: number
    private strength = 0
    private promotion = 1
    private promotionAge = 0
    private fading: number
    private low: boolean
    private readonly cells: Map<string, Set<FrontDensity>>
    private readonly col: number
    private readonly row: number
    private weight = 0
    private recoveryAge = 0
    private recoveryLeft = 0

    private readonly sprite: Phaser.GameObjects.Sprite

    constructor(scene: Game, private readonly front: GasPlane, private readonly alpha: number, private readonly cloud: SauloGasCloud) {
        const {sprite, data, frames, frame} = front
        this.sprite = sprite
        this.cells = FrontDensity.scenes.get(scene) ?? new Map()
        FrontDensity.scenes.set(scene, this.cells)
        this.col = Math.floor(sprite.x / SAULO_GAS_RADIUS)
        this.row = Math.floor(sprite.y / SAULO_GAS_RADIUS)
        const key = `${this.col}:${this.row}`
        const cell = this.cells.get(key) ?? new Set<FrontDensity>()
        const clip = data.clips.play
        this.fadeStart = clip.phases.find(([name]) => name === 'dissipation')![1]
        this.low = scene.graphicsQuality?.preset === 'low'
        this.fading = this.frameStrength(frame, frames.length)
        // Two stable slots per patch and depth; arrivals wait for a free slot.
        const patch = SAULO_GAS_RADIUS / 2
        this.bankKey = `front:${sprite.depth}:${Math.floor(cloud.x / patch)}:${Math.floor(cloud.y / patch)}`
        this.bank = this.cells.get(this.bankKey) ?? new Set<FrontDensity>()
        this.cells.set(this.bankKey, this.bank)
        this.link()
        cell.add(this)
        this.cells.set(key, cell)
        this.bank.add(this)
        this.refreshBank()
        this.apply()
    }

    private get targetAlpha() {
        return this.alpha / Math.min(2.6, 1 + .42 * Math.max(0, this.weight))
    }

    private apply(recover = false) {
        if (!this.sprite.scene) return
        const target = this.targetAlpha
        if (recover && target > this.sprite.alpha) {
            // The expired sprite is gone. Only the survivor's alpha needs to catch up.
            this.recoveryAge = this.cloud.age
            this.recoveryLeft = 1
        }
        if (target <= this.sprite.alpha) this.recoveryLeft = 0
        if (!this.recoveryLeft) this.sprite.alpha = target
    }

    // At least four updates with progress, even when combat skips atlas frames.
    private transitionStep(elapsed: number) {
        return Math.min(.25, Math.max(0, elapsed) * this.front.frames.length / SAULO_GAS_CLOUD_DURATION_MS)
    }

    recoverOpacity() {
        if (!this.recoveryLeft || !this.sprite.scene) return
        const elapsed = this.cloud.age - this.recoveryAge
        if (elapsed <= 0) return
        this.recoveryAge = this.cloud.age
        // Spread recovery over one atlas interval, even when combat skips frames.
        const step = Math.min(this.recoveryLeft, this.transitionStep(elapsed))
        this.sprite.alpha += (this.targetAlpha - this.sprite.alpha) * step / this.recoveryLeft
        this.recoveryLeft -= step
    }

    private link() {
        for (let x = this.col - 1; x <= this.col + 1; x++) {
            for (let y = this.row - 1; y <= this.row + 1; y++) {
                const cell = this.cells.get(`${x}:${y}`)
                if (!cell) continue
                for (const other of cell) {
                    const distance = Math.hypot(this.sprite.x - other.sprite.x, this.sprite.y - other.sprite.y)
                    if (distance >= SAULO_GAS_RADIUS) continue
                    const factor = 1 - distance / SAULO_GAS_RADIUS
                    this.neighbors.set(other, factor)
                    other.neighbors.set(this, factor)
                    this.weight += factor * other.strength
                }
            }
        }
    }

    private frameStrength(frame: number, count: number) {
        return Math.min(1, (1 - (frame + 1) / count) / (1 - this.fadeStart))
    }

    private contribute(value: number, recover = false) {
        const delta = value - this.strength
        if (!delta) return
        this.strength = value
        for (const [other, factor] of this.neighbors) {
            other.weight += delta * factor
            other.apply(recover)
        }
    }

    private refreshBank() {
        let slots = 2
        for (const member of this.bank) {
            if (!member.sprite.scene || member.sprite.active === false) continue
            const visible = !this.low || slots > 0
            member.low = this.low
            if (visible && !member.sprite.visible) {
                member.resumeFrame()
                if (this.low) {
                    member.promotion = 0
                    member.promotionAge = member.cloud.age
                }
            }
            member.sprite.visible = visible
            member.contribute(visible ? member.fading * member.promotion : 0)
            slots--
        }
    }

    // Another emitter may free a slot after this cloud's sync in the same step.
    private resumeFrame() {
        const {frames} = this.front
        const frame = gasFrameIndex(this.cloud.age, SAULO_GAS_CLOUD_DURATION_MS, frames.length)
        if (frame === this.front.frame) return
        this.front.frame = frame
        this.sprite.setFrame(frames[frame])
        this.fading = this.frameStrength(frame, frames.length)
    }

    syncPreset(low: boolean) {
        if (this.low === low) return
        this.low = low
        this.refreshBank()
    }

    syncContribution(frameChanged: boolean) {
        if (frameChanged) this.fading = this.frameStrength(this.front.frame, this.front.frames.length)
        if (this.promotion < 1) {
            // Ease in neighbor attenuation independently of atlas frame boundaries.
            const elapsed = this.cloud.age - this.promotionAge
            this.promotionAge = this.cloud.age
            this.promotion = Math.min(1, this.promotion + this.transitionStep(elapsed))
        } else if (!frameChanged) return
        this.contribute(this.fading * this.promotion)
    }

    release(expired = false) {
        const key = `${this.col}:${this.row}`
        const cell = this.cells.get(key)
        if (!cell?.delete(this)) return
        if (!cell.size) this.cells.delete(key)
        this.contribute(0, expired)
        for (const other of this.neighbors.keys()) other.neighbors.delete(this)
        this.neighbors.clear()
        this.bank.delete(this)
        if (!this.bank.size) this.cells.delete(this.bankKey)
        else this.refreshBank()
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

    add(cloud: SauloGasCloud) {
        if (this.destroyed || this.entries.has(cloud)) return
        const {x, y} = cloud
        const angle = gasVisualRotation(this.sequence++, x, y)
        const grid = this.scene.grid
        const placement = gasFrontPlacement(angle, y, grid?.geometry()??{top:0,cellH:1,rows:this.scene.physics.world.bounds.height})
        const back = this.plane(poisonVisuals.gas, x, y, cloud.age)
        back.sprite.setDepth(SAULO_POISON_GAS_DEPTH).setRotation(angle)
        const front = this.plane(poisonVisuals.gasFront, x + placement.offsetX, y + placement.offsetY, cloud.age, placement.width, placement.height)
        front.sprite.setDepth(placement.depth)
        front.sprite.flipX = placement.flip
        const density = new FrontDensity(this.scene, front, placement.alpha, cloud)
        this.entries.set(cloud, [back, Object.assign(front, {density})])
        return back.sprite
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
        return { sprite, frame, frames, data }
    }

    sync(clouds: readonly SauloGasCloud[]): void {
        if (this.destroyed) return
        const low = this.scene.graphicsQuality?.preset === 'low'
        for (const cloud of clouds) {
            const entry = this.entries.get(cloud)
            if (!entry) continue
            const front = entry[1]
            front.density.syncPreset(low)
            front.density.recoverOpacity()
            for (const plane of entry) {
                if (plane.sprite.active === false || !plane.sprite.scene) continue
                if (plane === front && !plane.sprite.visible) continue
                const next = gasFrameIndex(cloud.age, SAULO_GAS_CLOUD_DURATION_MS, plane.frames.length)
                const changed = next !== plane.frame
                if (changed) {
                    plane.frame = next
                    plane.sprite.setFrame(plane.frames[next])
                }
                if (plane === front) front.density.syncContribution(changed)
            }
        }
    }

    remove(cloud: SauloGasCloud): void {
        if (this.destroyed) return
        const entry = this.entries.get(cloud)
        if (entry) {
            this.entries.delete(cloud)
            entry[1].density.release(cloud.age >= SAULO_GAS_CLOUD_DURATION_MS)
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
