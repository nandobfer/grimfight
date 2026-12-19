import Phaser from "phaser"
import { fireVisuals } from "./visual/EffectVisualRegistry"

/** Stationary charge. Only the hidden Fireball owns physics and a budgeted light. */
export class FlamingOrbFx extends Phaser.GameObjects.Sprite {
    constructor(scene: Phaser.Scene, x: number, y: number) {
        const visual = fireVisuals.flamingOrb
        super(scene, x, y, visual.textureKey, visual.firstFrame)
        scene.add.existing(this)
        this.play(visual.createAnimation(this))
    }

    form() {
        const { scaleX, scaleY } = this
        this.setScale(scaleX * 0.35, scaleY * 0.35)
        return this.scene.tweens.add({ targets: this, scaleX, scaleY, duration: 140, ease: "Sine.easeOut" })
    }
}
