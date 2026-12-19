import Phaser from "phaser"
import { FIRE_SEQUENCES, fireFirstFrame, fireFrameNames, fireSpriteScale } from "./FireTextures"

const TORCH = FIRE_SEQUENCES.torch

const MIN_INTENSITY = 1
const MAX_INTENSITY = 4

/** Banguela's prepared orb owns its light until launch or cancellation. */
export class FireEffect extends Phaser.GameObjects.Sprite {
    private light?: Phaser.GameObjects.Light
    private lightTween?: Phaser.Tweens.Tween

    constructor(scene: Phaser.Scene, x: number, y: number) {
        super(scene, x, y, TORCH.key, fireFirstFrame(TORCH)) // Use the first frame as default
        this.setOrigin(0.5, 1)

        if (!scene.anims.exists(TORCH.animationKey)) {
            scene.anims.create({
                key: TORCH.animationKey,
                frames: fireFrameNames(TORCH).map((frame) => ({ key: TORCH.key, frame })),
                frameRate: TORCH.frameRate,
                repeat: TORCH.repeat,
            })
        }

        this.play(TORCH.animationKey)

        scene.add.existing(this)
        this.setApparentScale(TORCH.displayScale)

        if (scene.lights) {
            this.light = scene.lights.addLight(x, y, 150, 0xff6600, (MIN_INTENSITY + MAX_INTENSITY) / 2)
            this.lightTween = scene.tweens.add({
                targets: this.light,
                intensity: { from: MIN_INTENSITY, to: MAX_INTENSITY },
                duration: 500,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })
        }
    }

    /**
     * Scales the flame as the original full-size frames would be scaled; the atlas is
     * downscaled, so plain `setScale` would make it look smaller.
     */
    setApparentScale(scale: number) {
        const compensated = fireSpriteScale(TORCH, scale)
        return this.setScale(compensated.x, compensated.y)
    }

    override destroy(fromScene?: boolean): void {
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            this.scene?.lights?.removeLight(this.light)
            this.light = undefined
        }

        super.destroy(fromScene)
    }
}
