/**
 * Short highlight ring around a creature, drawn with Graphics so it renders in WebGL and in
 * Canvas (unlike post FX glow and sprite tint, which are WebGL-only or invisible in white).
 * Used by `Creature.glowTemporarily` when the graphics profile has no flash glow. A dark outline
 * under the coloured stroke keeps light colours (white) readable over any background.
 * One ring per owner: a new flash replaces the previous one; the graphic, its tween and the
 * owner listener are released when it fades out, is replaced or the owner is destroyed.
 */

export const FLASH_RING_RADIUS = 22
export const FLASH_RING_GROWTH = 10
const FLASH_RING_OUTLINE = 0x000000

export interface FlashRingOwner {
    x: number
    y: number
    depth: number
    displayHeight?: number
    active: boolean
    scene: Phaser.Scene
    once(event: "destroy", handler: () => void): unknown
    off(event: "destroy", handler: () => void): unknown
}

export class FlashRing {
    private graphic?: Phaser.GameObjects.Graphics
    private tween?: Phaser.Tweens.Tween
    private readonly onOwnerDestroyed = () => this.stop()

    constructor(private readonly owner: FlashRingOwner) {}

    get visible(): boolean {
        return Boolean(this.graphic)
    }

    /** Draws the ring at full strength and fades it out over `duration` ms. */
    play(color: number, duration: number): boolean {
        this.stop()
        const scene = this.owner.scene
        if (!scene?.add) return false

        const graphic = scene.add.graphics()
        graphic.setDepth(this.owner.depth + 1)
        this.graphic = graphic
        this.draw(1, color)
        this.follow()
        this.owner.once("destroy", this.onOwnerDestroyed)

        const progress = { value: 0 }
        this.tween = scene.tweens.add({
            targets: progress,
            value: 1,
            duration: Math.max(1, duration),
            ease: "Sine.easeOut",
            onUpdate: () => {
                this.draw(1 - progress.value, color, progress.value)
                this.follow()
            },
            onComplete: () => {
                this.tween = undefined
                this.stop()
            },
        })
        return true
    }

    private follow(): void {
        if (!this.graphic || !this.owner.active) return
        const lift = (this.owner.displayHeight ?? 0) * 0.25
        this.graphic.setPosition(this.owner.x, this.owner.y - lift)
    }

    private draw(alpha: number, color: number, progress = 0): void {
        const graphic = this.graphic
        if (!graphic) return
        const radius = FLASH_RING_RADIUS + FLASH_RING_GROWTH * progress
        graphic.clear()
        graphic.lineStyle(6, FLASH_RING_OUTLINE, 0.55 * alpha)
        graphic.strokeCircle(0, 0, radius)
        graphic.lineStyle(3, color, alpha)
        graphic.strokeCircle(0, 0, radius)
    }

    stop(): void {
        this.owner.off("destroy", this.onOwnerDestroyed)
        if (this.tween) {
            const tween = this.tween
            this.tween = undefined
            tween.stop()
            this.owner.scene?.tweens.remove(tween)
        }
        if (this.graphic) {
            this.graphic.destroy()
            this.graphic = undefined
        }
    }
}
