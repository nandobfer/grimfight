// src/game/FireEffect.ts
import Phaser from "phaser";
import { FIRE_SEQUENCES, fireFirstFrame, fireFrameNames, fireSpriteScale } from "./FireTextures";

const TORCH = FIRE_SEQUENCES.torch

export class FireEffect extends Phaser.GameObjects.Sprite {
    private light: Phaser.GameObjects.Light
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

        this.addLightEffect()
    }

    /**
     * Scales the flame as the original full-size frames would be scaled; the atlas is
     * downscaled, so plain `setScale` would make it look smaller.
     */
    setApparentScale(scale: number) {
        const compensated = fireSpriteScale(TORCH, scale)
        return this.setScale(compensated.x, compensated.y)
    }

    private addLightEffect() {
        if (this.scene.lights) {
            this.light = this.scene.lights.addLight(this.x, this.y, 150, 0xff6600, 2)

            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                // radius: { from: 150, to: 300 },
                intensity: { from: 1, to: 4 },
                duration: 500,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })

            const handleUpdate = () => {
                if (this.active && this.light) {
                    this.light.setPosition(this.x, this.y)
                }
            }

            this.scene.events.on("update", handleUpdate)
            this.once("destroy", () => {
                this.scene.events.off("update", handleUpdate)
                if (this.lightTween) {
                    this.lightTween.stop()
                    this.scene.tweens.remove(this.lightTween)
                    this.lightTween = undefined
                }
            })
        }
    }

    destroy(fromScene?: boolean): void {
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene?.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        if (this.light) {
            const scene = this.scene
            scene?.lights?.removeLight(this.light)
        }

        super.destroy(fromScene)
    }
}