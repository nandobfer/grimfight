/**
 * Short shot flash at a crossbow's mouth (GRI-58, Vania's rig atlas): the bolt itself flies, visible,
 * on its own hit line from the shooter's origin; this flash only marks where the drawn weapon fired.
 * Drawn with Graphics (WebGL and Canvas): a bright core and a short streak toward the shot. It never
 * collides with anything. The graphic lives in the scene's `perRoundFx`, so a floor cleanup takes it
 * too; its tween and graphic are released when it fades out or is destroyed, whichever comes first.
 */
import type Phaser from "phaser"

export const CROSSBOW_MUZZLE_FLASH_MS = 140
const CORE_RADIUS = 2.5
const STREAK_LENGTH = 7

export interface CrossbowMuzzleFlashScene {
    add: { graphics(): Phaser.GameObjects.Graphics }
    tweens: { add(config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween; remove(tween: Phaser.Tweens.Tween): unknown }
    perRoundFx?: { add(child: Phaser.GameObjects.GameObject): unknown }
}

export class CrossbowMuzzleFlash {
    readonly graphic: Phaser.GameObjects.Graphics
    private tween?: Phaser.Tweens.Tween

    /** `angle` points the streak at the shot (radians); `silver` marks the Silver Bolt. */
    constructor(
        private readonly scene: CrossbowMuzzleFlashScene,
        x: number,
        y: number,
        angle: number,
        depth: number,
        private readonly silver = false
    ) {
        const graphic = scene.add.graphics()
        this.graphic = graphic
        graphic.setPosition(x, y)
        graphic.setRotation(angle)
        graphic.setDepth(depth)
        scene.perRoundFx?.add(graphic)
        graphic.once("destroy", () => this.stopTween())
        this.draw(1)

        const progress = { value: 0 }
        this.tween = scene.tweens.add({
            targets: progress,
            value: 1,
            duration: CROSSBOW_MUZZLE_FLASH_MS,
            ease: "Quad.easeOut",
            onUpdate: () => this.draw(1 - progress.value, progress.value),
            onComplete: () => {
                this.tween = undefined
                this.destroy()
            },
        })
    }

    get active(): boolean {
        return this.graphic.active
    }

    destroy() {
        this.stopTween()
        if (this.graphic.active) this.graphic.destroy()
    }

    private stopTween() {
        if (!this.tween) return
        const tween = this.tween
        this.tween = undefined
        tween.stop()
        this.scene.tweens.remove(tween)
    }

    private draw(alpha: number, progress = 0) {
        const graphic = this.graphic
        const color = this.silver ? 0xe8f4ff : 0xffe2a8
        const radius = CORE_RADIUS * (1 + progress) * (this.silver ? 1.5 : 1)
        graphic.clear()
        graphic.fillStyle(color, alpha)
        graphic.fillCircle(0, 0, radius)
        graphic.lineStyle(1.5, color, alpha * 0.9)
        graphic.lineBetween(0, 0, STREAK_LENGTH * (1 + progress), 0)
    }
}
