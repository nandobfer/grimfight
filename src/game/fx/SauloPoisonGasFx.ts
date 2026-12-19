import type { Game } from "../scenes/Game"
import { SAULO_GAS_CLOUD_DURATION_MS, SAULO_GAS_RADIUS } from "../creature/classes/SauloPoisonGas"
import {
    SAULO_POISON_GAS_DEPTH,
    SAULO_POISON_GAS_OUTLINE_DEPTH,
    drawGasOutline,
    gasAtlasScale,
    gasFrameIndex,
    gasUnionOutline,
    gasVisualRotation,
    type SauloGasArc,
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

/**
 * Presentation of Saulo's gas clouds. One sampled atlas sprite per logical cloud and one shared
 * silhouette Graphics per emitter; the combat flow owns positions, ages, pulses and expiration.
 */
export class SauloPoisonGasFx {
    private readonly scene: Game
    private readonly frames: string[]
    private readonly spriteScale: number
    private readonly entries = new Map<SauloGasCloud, GasEntry>()
    private outline?: Phaser.GameObjects.Graphics
    private outlineDirty = false
    private arcs: SauloGasArc[] = []
    private drawnDetail = 0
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
        this.outlineDirty = true
        this.syncOutline()
    }

    /** Advances only the cloud frames whose index changed; geometry is rebuilt on add/remove. */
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
        this.syncOutline()
    }

    remove(cloud: SauloGasCloud): void {
        if (this.destroyed) return
        const entry = this.entries.get(cloud)
        if (entry) {
            this.entries.delete(cloud)
            this.release(entry.sprite)
        }
        this.outlineDirty = true
    }

    /** Idempotent: releases every sprite and the outline registered for the round. */
    destroy(): void {
        if (this.destroyed) return
        this.destroyed = true
        for (const entry of this.entries.values()) this.release(entry.sprite)
        this.entries.clear()
        this.releaseOutline()
        this.outlineDirty = false
    }

    private syncOutline(): void {
        const detail = this.outlineDetail()
        if (!this.outlineDirty && this.drawnDetail === detail) return
        if (this.outlineDirty) {
            this.outlineDirty = false
            this.arcs = gasUnionOutline([...this.entries.keys()], SAULO_GAS_RADIUS)
        }
        this.drawnDetail = detail
        if (!this.arcs.length) return this.releaseOutline()
        const outline = this.ensureOutline()
        if (!outline) return
        drawGasOutline(outline, this.arcs, detail)
    }

    private ensureOutline(): Phaser.GameObjects.Graphics | undefined {
        if (this.destroyed) return undefined
        if (!this.outline) {
            this.outline = this.scene.add.graphics()
            this.outline.setDepth(SAULO_POISON_GAS_OUTLINE_DEPTH)
            this.scene.perRoundFx.add(this.outline)
        }
        return this.outline.scene && this.outline.active ? this.outline : undefined
    }

    private outlineDetail(): number {
        const raw: unknown = this.scene.graphicsQuality?.profile?.particles?.quantityScale
        return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.max(0.35, Math.min(1, raw)) : 1
    }

    private releaseOutline(): void {
        const outline = this.outline
        this.outline = undefined
        if (outline) this.release(outline)
    }

    private release(object: Phaser.GameObjects.GameObject): void {
        if (!object.scene) return
        this.scene.perRoundFx?.remove(object, false, false)
        object.destroy()
    }
}
