// src/game/FireEffect.ts
import Phaser from "phaser"
import type { TorchFlicker } from "../systems/Graphics/GraphicsQuality"
import { FIRE_SEQUENCES, fireFirstFrame, fireFrameNames, fireSpriteScale } from "./FireTextures"

const TORCH = FIRE_SEQUENCES.torch

export const TORCH_LIGHT_RADIUS = 150
export const TORCH_LIGHT_COLOR = 0xff6600
export const TORCH_MIN_INTENSITY = 1
export const TORCH_MAX_INTENSITY = 4
/** Intensity of a torch that does not flicker (middle of the flicker range). */
export const TORCH_STATIC_INTENSITY = (TORCH_MIN_INTENSITY + TORCH_MAX_INTENSITY) / 2

/**
 * Fixed arena torch. Its position never changes, so its light is placed once (no per-frame
 * update). The flicker mode comes from the graphics profile and is switched in place: the
 * light is never recreated, so switching presets cannot stack torch lights.
 */
export class FireEffect extends Phaser.GameObjects.Sprite {
    private light?: Phaser.GameObjects.Light
    private lightTween?: Phaser.Tweens.Tween
    private flickerMode?: TorchFlicker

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
            this.light = scene.lights.addLight(this.x, this.y, TORCH_LIGHT_RADIUS, TORCH_LIGHT_COLOR, TORCH_STATIC_INTENSITY)
        }
        this.setFlicker("tween")
    }

    get flicker(): TorchFlicker | undefined {
        return this.flickerMode
    }

    /**
     * Scales the flame as the original full-size frames would be scaled; the atlas is
     * downscaled, so plain `setScale` would make it look smaller.
     */
    setApparentScale(scale: number) {
        const compensated = fireSpriteScale(TORCH, scale)
        return this.setScale(compensated.x, compensated.y)
    }

    get hasLight(): boolean {
        return Boolean(this.light)
    }

    setFlicker(mode: TorchFlicker): void {
        if (mode === this.flickerMode) return
        this.flickerMode = mode
        this.stopTween()
        if (!this.light) return

        if (mode === "tween") {
            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                intensity: { from: TORCH_MIN_INTENSITY, to: TORCH_MAX_INTENSITY },
                duration: 500,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })
            return
        }

        // "stepped" is driven by the shared torch timer; both start from the resting intensity.
        this.light.intensity = TORCH_STATIC_INTENSITY
    }

    /** Used by the shared timer of the stepped mode. */
    setLightIntensity(intensity: number): void {
        if (this.light) this.light.intensity = intensity
    }

    private stopTween(): void {
        if (!this.lightTween) return
        this.lightTween.stop()
        this.scene?.tweens.remove(this.lightTween)
        this.lightTween = undefined
    }

    destroy(fromScene?: boolean): void {
        this.stopTween()
        if (this.light) {
            this.scene?.lights?.removeLight(this.light)
            this.light = undefined
        }

        super.destroy(fromScene)
    }
}
